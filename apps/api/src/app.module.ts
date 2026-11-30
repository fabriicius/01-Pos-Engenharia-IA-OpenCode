import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AppController } from "./app.controller";
import { ObservabilityModule } from "./observability/observability.module";
import { AuthModule } from "./auth/auth.module";
import { ROOT_ENV_FILE } from "../../../scripts/database-config.cjs";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ROOT_ENV_FILE,
      ignoreEnvFile: process.env.NODE_ENV === "test",
    }),
    ObservabilityModule,
    AuthModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
