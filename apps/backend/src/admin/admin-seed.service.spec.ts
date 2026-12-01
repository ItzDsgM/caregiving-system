import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { AdminSeedService, INITIAL_SEED_KEY } from './admin-seed.service';
import { User } from '../users/entities/user.entity';
import { CaregiverProfile } from '../caregiver-profiles/entities/caregiver-profile.entity';
import { CaregiverDocument } from '../caregiver-profiles/entities/caregiver-document.entity';
import { JobOffer } from '../job-offers/entities/job-offer.entity';
import { Application } from '../applications/entities/application.entity';
import { ContactRequest } from '../contact-requests/entities/contact-request.entity';
import { Review } from '../reviews/entities/review.entity';
import { SeedExecution } from './entities/seed-execution.entity';
import { UserRole } from '../common/enums/user-role.enum';

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashed_secret_password'),
}));

function createMockRepo() {
  return {
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(2),
    create: jest.fn().mockImplementation((dto) => dto),
    save: jest.fn().mockImplementation(async (entity) => entity),
  };
}

describe('AdminSeedService', () => {
  let service: AdminSeedService;
  let userRepo: jest.Mocked<Partial<Repository<User>>>;
  let repos: Map<unknown, ReturnType<typeof createMockRepo>>;
  let dataSource: jest.Mocked<Partial<DataSource>>;

  beforeEach(async () => {
    jest.clearAllMocks();
    delete process.env.ADMIN_AUTO_SEED;

    userRepo = {
      findOne: jest.fn(),
      count: jest.fn().mockResolvedValue(5),
      create: jest.fn().mockImplementation((dto) => dto as User),
      save: jest.fn().mockImplementation(async (user) => user as User),
    };

    repos = new Map<unknown, ReturnType<typeof createMockRepo>>([
      [User, createMockRepo()],
      [CaregiverProfile, createMockRepo()],
      [CaregiverDocument, createMockRepo()],
      [JobOffer, createMockRepo()],
      [Application, createMockRepo()],
      [ContactRequest, createMockRepo()],
      [Review, createMockRepo()],
      [SeedExecution, createMockRepo()],
    ]);

    dataSource = {
      getRepository: jest.fn().mockImplementation((entity) => {
        if (!repos.has(entity)) {
          repos.set(entity, createMockRepo());
        }
        return repos.get(entity);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminSeedService,
        {
          provide: getRepositoryToken(User),
          useValue: userRepo,
        },
        {
          provide: DataSource,
          useValue: dataSource,
        },
      ],
    }).compile();

    service = module.get<AdminSeedService>(AdminSeedService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('onApplicationBootstrap', () => {
    it('should skip admin auto-seeding when ADMIN_AUTO_SEED is false', async () => {
      process.env.ADMIN_AUTO_SEED = 'false';

      await service.onApplicationBootstrap();

      expect(userRepo.findOne).not.toHaveBeenCalled();
    });

    it('should seed admin user when no admin exists in repository', async () => {
      (userRepo.findOne as jest.Mock).mockResolvedValue(null);

      await service.onApplicationBootstrap();

      expect(userRepo.findOne).toHaveBeenCalledWith({
        where: { role: UserRole.ADMIN },
      });
      expect(bcrypt.hash).toHaveBeenCalledWith('AdminSecret123!', 10);
      expect(userRepo.create).toHaveBeenCalledWith({
        email: 'admin@careconnect.com',
        password: 'hashed_secret_password',
        firstName: 'System',
        lastName: 'Admin',
        phone: '+573110000000',
        role: UserRole.ADMIN,
        isActive: true,
      });
      expect(userRepo.save).toHaveBeenCalled();
    });

    it('should not seed admin user when an admin already exists', async () => {
      const existingAdmin = {
        id: 'admin-id-1',
        email: 'existing.admin@careconnect.com',
        role: UserRole.ADMIN,
      } as User;
      (userRepo.findOne as jest.Mock).mockResolvedValue(existingAdmin);

      await service.onApplicationBootstrap();

      expect(userRepo.findOne).toHaveBeenCalledWith({
        where: { role: UserRole.ADMIN },
      });
      expect(userRepo.create).not.toHaveBeenCalled();
      expect(userRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('seedDatabase', () => {
    it('should execute full database seed, record execution marker, and return summary', async () => {
      (userRepo.findOne as jest.Mock).mockResolvedValue(null);

      const result = await service.seedDatabase();

      expect(result).toHaveProperty('message');
      expect(result).toHaveProperty('counts');
      expect(result.counts.caregivers).toBe(2);
      expect(result.counts.clients).toBe(2);
      expect(dataSource.getRepository).toHaveBeenCalled();
      expect(repos.get(SeedExecution)!.save).toHaveBeenCalledWith(
        expect.objectContaining({ seedKey: INITIAL_SEED_KEY }),
      );
    });
  });

  describe('seedIfNotExecuted', () => {
    it('should populate database on first execution when marker and demo records do not exist', async () => {
      const executionDate = new Date('2026-12-01T22:30:00.000Z');
      const seedExecRepo = repos.get(SeedExecution)!;
      let storedExecution: Record<string, unknown> | null = null;

      seedExecRepo.findOne.mockImplementation(async () => storedExecution);
      seedExecRepo.save.mockImplementation(async (entity) => {
        storedExecution = { ...entity, executedAt: executionDate };
        return storedExecution;
      });

      const result = await service.seedIfNotExecuted();

      expect(result.alreadyExecuted).toBe(false);
      expect(result.executed).toBe(true);
      expect(result.seedKey).toBe(INITIAL_SEED_KEY);
      expect(result.executedAt).toBe(executionDate.toISOString());
      expect(repos.get(User)!.save).toHaveBeenCalled();
      expect(seedExecRepo.save).toHaveBeenCalledTimes(1);
    });

    it('should skip seeding and return alreadyExecuted=true when marker already exists', async () => {
      const executionDate = new Date('2026-12-01T20:00:00.000Z');
      const seedExecRepo = repos.get(SeedExecution)!;
      seedExecRepo.findOne.mockResolvedValue({
        id: 'exec-1',
        seedKey: INITIAL_SEED_KEY,
        executedAt: executionDate,
      });

      const result = await service.seedIfNotExecuted();

      expect(result.alreadyExecuted).toBe(true);
      expect(result.executed).toBe(false);
      expect(result.executedAt).toBe(executionDate.toISOString());
      expect(repos.get(User)!.save).not.toHaveBeenCalled();
      expect(bcrypt.hash).not.toHaveBeenCalled();
    });

    it('should detect legacy seeded dataset, backfill marker, and skip re-seeding', async () => {
      const seedExecRepo = repos.get(SeedExecution)!;
      const dsUserRepo = repos.get(User)!;
      const dsOfferRepo = repos.get(JobOffer)!;

      seedExecRepo.findOne.mockResolvedValue(null);
      seedExecRepo.save.mockImplementation(async (entity) => ({
        ...entity,
        executedAt: '2026-12-01T21:15:00.000Z',
      }));
      dsUserRepo.findOne.mockResolvedValue({ id: 'existing-user' });
      dsOfferRepo.findOne.mockResolvedValue({ id: 'existing-offer' });

      const result = await service.seedIfNotExecuted();

      expect(result.alreadyExecuted).toBe(true);
      expect(result.executed).toBe(false);
      expect(result.executedAt).toBe('2026-12-01T21:15:00.000Z');
      expect(dsUserRepo.save).not.toHaveBeenCalled();
      expect(seedExecRepo.save).toHaveBeenCalledTimes(1);
    });

    it('should serialize concurrent calls so the seed only runs once', async () => {
      const seedExecRepo = repos.get(SeedExecution)!;
      let storedExecution: Record<string, unknown> | null = null;

      seedExecRepo.findOne.mockImplementation(async () => storedExecution);
      seedExecRepo.save.mockImplementation(async (entity) => {
        storedExecution = { ...entity, executedAt: new Date('2026-12-01T22:35:00.000Z') };
        return storedExecution;
      });

      const [first, second] = await Promise.all([
        service.seedIfNotExecuted(),
        service.seedIfNotExecuted(),
      ]);

      expect(first.executed).toBe(true);
      expect(first.alreadyExecuted).toBe(false);
      expect(second.executed).toBe(false);
      expect(second.alreadyExecuted).toBe(true);
    });

    it('should recover gracefully if another replica inserts the marker concurrently', async () => {
      const seedExecRepo = repos.get(SeedExecution)!;
      const concurrentRecord = {
        id: 'exec-replica',
        seedKey: INITIAL_SEED_KEY,
        executedAt: new Date('2026-12-01T22:40:00.000Z'),
      };

      seedExecRepo.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(concurrentRecord);
      seedExecRepo.save.mockRejectedValueOnce(new Error('duplicate key value'));

      const dsUserRepo = repos.get(User)!;
      const dsOfferRepo = repos.get(JobOffer)!;
      dsUserRepo.findOne.mockResolvedValue({ id: 'existing-user' });
      dsOfferRepo.findOne.mockResolvedValue({ id: 'existing-offer' });

      const result = await service.seedIfNotExecuted();

      expect(result.alreadyExecuted).toBe(true);
      expect(result.executedAt).toBe(concurrentRecord.executedAt.toISOString());
    });

    it('should rethrow unexpected errors when saving execution marker fails without concurrent record', async () => {
      const seedExecRepo = repos.get(SeedExecution)!;
      seedExecRepo.findOne.mockResolvedValue(null);
      seedExecRepo.save.mockRejectedValueOnce(new Error('db connection lost'));

      const dsUserRepo = repos.get(User)!;
      const dsOfferRepo = repos.get(JobOffer)!;
      dsUserRepo.findOne.mockResolvedValue({ id: 'existing-user' });
      dsOfferRepo.findOne.mockResolvedValue({ id: 'existing-offer' });

      await expect(service.seedIfNotExecuted()).rejects.toThrow('db connection lost');
    });
  });

  describe('getSeedStatus', () => {
    it('should return alreadyExecuted=true with timestamp when execution marker exists', async () => {
      const executionDate = new Date('2026-12-01T19:00:00.000Z');
      repos.get(SeedExecution)!.findOne.mockResolvedValue({
        seedKey: INITIAL_SEED_KEY,
        executedAt: executionDate,
      });

      const status = await service.getSeedStatus();

      expect(status.alreadyExecuted).toBe(true);
      expect(status.executedAt).toBe(executionDate.toISOString());
      expect(status.seedKey).toBe(INITIAL_SEED_KEY);
    });

    it('should return alreadyExecuted=false when neither marker nor legacy dataset exists', async () => {
      repos.get(SeedExecution)!.findOne.mockResolvedValue(null);
      repos.get(User)!.findOne.mockResolvedValue(null);

      const status = await service.getSeedStatus();

      expect(status.alreadyExecuted).toBe(false);
      expect(status.executedAt).toBeNull();
    });
  });
});
