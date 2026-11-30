# Contrato de arquitetura e decisões de implementação

Leia esta referência no diagnóstico, planejamento, implementação e revisão arquitetural. Os nomes do exemplo são convenções-alvo; inspecione o código atual antes de usá-los.

## Estrutura por capacidade

```text
apps/api/src/<capability>/
  interface/
    <flow>.request-handler.ts
    dto/
    guards/
  application/
    <flow>.use-case.ts
    ports/                         # quando o contrato pertence à aplicação
  domain/
    entities/
    value-objects/
    ports/                         # ou arquivos de ports já consolidados
    errors.ts
  infrastructure/
    persistence/
    email/
    configuration/
  <capability>.module.ts            # composition root; pode conhecer adapters
```

Crie subpastas quando ajudarem a organizar código real; não exija diretórios vazios para satisfazer uma árvore ilustrativa. Os ports existentes em `domain/ports.ts` podem permanecer se pertencem ao núcleo e não vazam tipos externos. Ports específicos da aplicação podem viver em `application/ports/`.

| Origem           | Dependências de produção permitidas                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| `domain`         | Próprio domínio e bibliotecas puras adequadas; nenhum adapter, application ou framework                |
| `application`    | Própria aplicação, domínio e seus ports; nenhuma interface ou infraestrutura                           |
| `interface`      | Application/domínio para contratos e erros, framework HTTP; nenhum repository/SDK concreto             |
| `infrastructure` | Domínio, ports da application e bibliotecas externas para implementar adapters; nenhuma interface HTTP |
| Composition root | Camadas e framework necessários para registrar adapters, handlers e use cases                          |

Uma dependência para outro domínio exige contrato público deliberado; não importe repositories, handlers ou arquivos internos de outra slice. Código transversal já existente, como observabilidade técnica, não precisa virar slice nem contaminar o núcleo. Passe dados e contratos puros para o núcleo e mantenha instrumentação técnica nos adapters/composição.

## Request handler no NestJS

Request handler é o adapter de entrada de **um endpoint**. O NestJS ainda precisa de `@Controller` e decorators de rota; trocar o padrão não significa remover seu mecanismo de roteamento.

```typescript
// interface/sign-in.request-handler.ts
@Controller("auth")
export class SignInRequestHandler {
  constructor(private readonly useCase: SignInUseCase) {}

  @Post("sign-in")
  @HttpCode(HttpStatus.OK)
  async handle(@Body() request: SignInRequestDto): Promise<SignInResponseDto> {
    // Mapeie explicitamente DTO HTTP para input puro quando necessário.
    // Traduza os erros conhecidos para o mesmo contrato HTTP anterior.
    return this.useCase.execute({
      email: request.email,
      password: request.password,
    });
  }
}
```

O trecho omite imports e mapeamento de erros para destacar a relação; não copie removendo o tratamento de erros existente. Registre cada handler no array `controllers` do módulo e preserve prefixo global, DTOs, validação e metadados necessários à DI. Não mantenha o controller antigo registrado em paralelo. Um handler não tem um segundo método público decorado como rota; helpers privados não são novos endpoints.

Não instale CQRS nem adicione um controller roteador chamando outro handler. Para este contrato, handler recebe HTTP diretamente e chama `execute` do seu use case correspondente.

## Use case sem dependências técnicas

Use entrada/saída puras e receba ports e configurações necessárias por construtor. Mantenha `execute` como entrada pública do fluxo. Helpers, regras de domínio e ports podem ser reutilizados; a exclusividade 1:1 vale para os use cases de entrada HTTP, não impede adapters não HTTP de consumir contratos quando explicitamente planejado.

No NestJS, uma classe pura pode ser fornecida via factory no módulo:

```typescript
{
  provide: SignInUseCase,
  useFactory: (
    unitOfWork: UnitOfWork,
    passwordHasher: PasswordHasher,
    accessTokens: AccessTokenService,
    email: EmailService,
    config: ConfigService,
  ) => new SignInUseCase(
    unitOfWork,
    passwordHasher,
    accessTokens,
    email,
    { appUrl: config.get<string>("APP_URL") ?? "http://localhost:5173" },
  ),
  inject: [UnitOfWork, PasswordHasher, AccessTokenService, EmailService, ConfigService],
}
```

O exemplo é uma proposta de wiring, não afirma que o construtor atual já aceita esse último argumento. Mova leitura de ambiente e defaults preservando comportamento. Não importe `@Injectable`, `ConfigService`, Drizzle, `Request`, `Response` ou DTO validado por decorators para dentro de `application`/`domain`. A abstração de um port pode ser classe abstrata usada como token ou interface com token explícito no módulo, conforme padrões locais.

## Endpoints e guards

Inspecione o caminho completo de cada request. No estado inicial deste projeto, `SignInController` expõe `POST /auth/sign-in` e `GET /auth/me`; o segundo devolve `request.currentSession`, preenchido por `SessionGuard` mediante `GetCurrentSessionUseCase`. Não conclua que são fluxos separados só porque existe um arquivo por use case.

Ao planejar `GetCurrentSessionRequestHandler`, atribua-lhe a chamada direta ao use case de sessão. Elimine a execução duplicada do mesmo fluxo no guard desse endpoint. Preserve validação de Bearer, versão/revogação e o mesmo erro 401. Outros endpoints protegidos podem continuar usando política de autenticação compartilhada com ports/domínio, sem transformar o guard em dispatcher dos seus use cases de negócio. Documente a decisão e teste chamadas e side effects relevantes.

## Critérios além de nomes

- Um arquivo `*.request-handler.ts` com duas rotas ainda viola o contrato.
- Um `UseCase` que importa repository concreto viola inversão de dependência mesmo estando na pasta correta.
- Um handler que só chama repository não tem use case de entrada.
- Dois handlers que chamam a mesma classe de use case violam 1:1, mesmo usando instâncias distintas.
- Extraia lógica comum para serviços de domínio/ports/helpers; não encadeie use cases de entrada para disfarçar fluxos compartilhados.
- DTO de transporte pode ter a mesma estrutura de um input puro; o núcleo não deve importá-lo.
- Um composition root que importa infraestrutura é esperado, não um falso positivo arquitetural.
- Um endpoint simples ainda deve constar no inventário. Justifique organização e necessidade de use case segundo o escopo, sem alterar seu contrato ou inventar uma capacidade de negócio.
