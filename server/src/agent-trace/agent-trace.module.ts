import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AgentTraceController } from './agent-trace.controller';
import { AgentTrace, AgentTraceSchema } from './schemas/agent-trace.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AgentTrace.name, schema: AgentTraceSchema },
    ]),
  ],
  controllers: [AgentTraceController],
})
export class AgentTraceModule {}
