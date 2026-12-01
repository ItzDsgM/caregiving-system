import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

export interface SeedExecutionSummary {
  users: number;
  caregivers: number;
  clients: number;
  jobOffers: number;
  applications: number;
  contactRequests: number;
  reviews: number;
}

/**
 * Persistent ledger of executed database seed runs.
 * Guarantees idempotent public seed verification in PostgreSQL / Neon across restarts.
 */
@Entity('seed_executions')
export class SeedExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  seedKey: string;

  @Column({ type: 'jsonb', nullable: true })
  summary: SeedExecutionSummary | null;

  @CreateDateColumn({ type: 'timestamp with time zone' })
  executedAt: Date;
}
