import { ConfigService } from "@nestjs/config";
import { listenPort } from "./listen-port";
import { NestFactory } from "@nestjs/core";
import { DatabaseClient } from "./auth/infrastructure/database";
import { AppModule } from "./app.module";
import { ObservabilityService } from "./observability/observability.service";
import { configureApp } from "./setup";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  app.enableShutdownHooks();
  await app.get(ObservabilityService).start();
  app.get(DatabaseClient).startMonitoring();
  await app.listen(
    listenPort(app.get(ConfigService).get<string>("PORT")),
    app.get(ConfigService).get<string>("HOST") ?? "0.0.0.0",
  );
}

void bootstrap();
