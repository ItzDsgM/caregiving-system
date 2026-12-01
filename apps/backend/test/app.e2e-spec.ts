import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import bcrypt from 'bcrypt';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { UserRole } from '../src/common/enums/user-role.enum';
import { CareSpecialty } from '../src/common/enums/care-specialty.enum';
import { User } from '../src/users/entities/user.entity';
import { generateTotp } from '../src/auth/utils/totp.util';

describe('CareConnect API (e2e Complete Lifecycle)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'ci-e2e-secret-key-for-testing';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    dataSource = app.get(DataSource);
    try {
      await dataSource.query(
        'TRUNCATE TABLE "users", "seed_executions" RESTART IDENTITY CASCADE',
      );
    } catch {
      // ignore if empty or fresh
    }
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      try {
        await dataSource.query(
          'TRUNCATE TABLE "users", "seed_executions" RESTART IDENTITY CASCADE',
        );
        const passwordHash = await bcrypt.hash('AdminSecret123!', 10);
        const userRepo = dataSource.getRepository(User);
        const admin = userRepo.create({
          id: 'a0000000-0000-0000-0000-000000000001',
          email: 'admin@careconnect.com',
          password: passwordHash,
          firstName: 'System',
          lastName: 'Admin',
          phone: '+573110000000',
          role: UserRole.ADMIN,
          isActive: true,
        });
        await userRepo.save(admin);
      } catch {
        // ignore
      }
    }
    await app?.close();
  });

  // Test state variables
  let caregiverToken = '';
  let caregiverId = '';
  let clientToken = '';
  let clientId = '';
  let adminToken = '';
  let jobOfferId = '';
  let applicationId = '';
  let contactRequestId = '';

  const caregiverData = {
    email: 'e2e-caregiver@example.com',
    password: 'Password123!',
    firstName: 'Camila',
    lastName: 'Perez',
    phone: '+573001112233',
    role: UserRole.CAREGIVER,
  };

  const clientData = {
    email: 'e2e-client@example.com',
    password: 'Password123!',
    firstName: 'David',
    lastName: 'Morales',
    phone: '+573105556677',
    role: UserRole.CLIENT,
  };

  describe('1. Module 01-Auth & Users', () => {

    it('POST /api/v1/auth/register - should register CAREGIVER and auto-seed profile', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send(caregiverData)
        .expect(201);

      expect(res.body).toHaveProperty('id');
      expect(res.body.email).toBe(caregiverData.email);
      expect(res.body.role).toBe(UserRole.CAREGIVER);
      caregiverId = res.body.id;
    });

    it('POST /api/v1/auth/register - should register CLIENT', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send(clientData)
        .expect(201);

      expect(res.body).toHaveProperty('id');
      expect(res.body.role).toBe(UserRole.CLIENT);
      clientId = res.body.id;
      expect(clientId).toBeDefined();
    });

    it('POST /api/v1/auth/register - should reject direct ADMIN registration with 400', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: 'admin.infiltrator@example.com',
          password: 'Password123!',
          firstName: 'Bad',
          lastName: 'Actor',
          phone: '+573000000000',
          role: UserRole.ADMIN,
        })
        .expect(400);
    });

    it('POST /api/v1/auth/login - should authenticate CAREGIVER and return JWT', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: caregiverData.email,
          password: caregiverData.password,
        })
        .expect(200);

      expect(res.body).toHaveProperty('access_token');
      caregiverToken = res.body.access_token;
    });

    it('POST /api/v1/auth/login - should authenticate CLIENT and return JWT', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: clientData.email,
          password: clientData.password,
        })
        .expect(200);

      expect(res.body).toHaveProperty('access_token');
      clientToken = res.body.access_token;
    });

    it('GET /api/v1/users/me - should get user details for authenticated user', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${caregiverToken}`)
        .expect(200);

      expect(res.body.email).toBe(caregiverData.email);
    });
  });

  describe('2. Module 02-Caregiver-Profile', () => {
    it('PATCH /api/v1/caregivers/me - should update caregiver profile', async () => {
      const updateData = {
        bio: 'Compassionate licensed caregiver with 5 years experience specializing in post-surgery recovery.',
        yearsOfExperience: 5,
        specialties: [CareSpecialty.ELDERLY_CARE, CareSpecialty.COGNITIVE_DISABILITY],
        hourlyRate: 30.0,
        city: 'Bogota',
        neighborhoods: ['Chapinero', 'Teusaquillo'],
        maxCoverageRadiusKm: 12,
        availability: [
          {
            day: 'MONDAY',
            shifts: ['MORNING'],
          },
        ],
      };

      const res = await request(app.getHttpServer())
        .patch('/api/v1/caregivers/me')
        .set('Authorization', `Bearer ${caregiverToken}`)
        .send(updateData);

      if (res.status !== 200) {
        console.error('PATCH /caregivers/me ERROR:', JSON.stringify(res.body, null, 2));
      }
      expect(res.status).toBe(200);

      expect(res.body.yearsOfExperience).toBe(5);
      expect(res.body.city).toBe('Bogota');
    });

    it('GET /api/v1/caregivers/me - should retrieve current caregiver profile', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/caregivers/me')
        .set('Authorization', `Bearer ${caregiverToken}`)
        .expect(200);

      expect(res.body.city).toBe('Bogota');
    });

    it('GET /api/v1/caregivers/:id - should get public profile with masked sensitive data', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/caregivers/${caregiverId}`)
        .expect(200);

      expect(res.body).toHaveProperty('firstName', caregiverData.firstName);
      expect(res.body).not.toHaveProperty('phone');
      expect(res.body).not.toHaveProperty('email');
    });
  });

  describe('3. Module 03-Job-Offers', () => {
    it('POST /api/v1/job-offers - CLIENT should create an open job offer', async () => {
      const offerData = {
        title: 'Elderly assistance needed for senior father in Bogota',
        description: 'Assistance with routine medication, mobility, and preparation of healthy lunch.',
        careType: 'ELDERLY_CARE',
        locationCity: 'Bogota',
        locationZone: 'Chapinero',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        requiredSchedule: [{ day: 'MONDAY', shifts: ['MORNING'] }],
        budgetMin: 25.0,
        budgetMax: 35.0,
      };

      const res = await request(app.getHttpServer())
        .post('/api/v1/job-offers')
        .set('Authorization', `Bearer ${clientToken}`)
        .send(offerData)
        .expect(201);

      expect(res.body).toHaveProperty('id');
      expect(res.body.status).toBe('OPEN');
      jobOfferId = res.body.id;
    });

    it('GET /api/v1/job-offers - should list public open job offers', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/job-offers?city=Bogota&page=1&limit=10')
        .expect(200);

      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.meta).toHaveProperty('totalItems');
    });

    it('GET /api/v1/job-offers/my-offers - CLIENT should view their offers with application count', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/job-offers/my-offers')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);

      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toHaveProperty('applicationsCount', 0);
    });
  });

  describe('4. Module 04-Applications & Privacy Unlocking', () => {
    it('POST /api/v1/job-offers/:id/apply - CAREGIVER should apply to open offer', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/job-offers/${jobOfferId}/apply`)
        .set('Authorization', `Bearer ${caregiverToken}`)
        .send({
          coverLetter: 'I am certified and live near Chapinero, fully available on Monday mornings.',
          proposedRate: 30.0,
        })
        .expect(201);

      expect(res.body.status).toBe('PENDING');
      applicationId = res.body.id;
    });

    it('POST /api/v1/job-offers/:id/apply - should reject duplicate application with 409 Conflict', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/job-offers/${jobOfferId}/apply`)
        .set('Authorization', `Bearer ${caregiverToken}`)
        .send({
          coverLetter: 'Attempting to apply a second time.',
        })
        .expect(409);
    });

    it('GET /api/v1/job-offers/:id/applications - CLIENT should view candidates with masked contact details', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/job-offers/${jobOfferId}/applications`)
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);

      expect(res.body).toHaveLength(1);
      expect(res.body[0].caregiver).toHaveProperty('firstName', 'Camila');
      expect(res.body[0].caregiver).not.toHaveProperty('phone');
      expect(res.body[0].caregiver).not.toHaveProperty('email');
    });

    it('PATCH /api/v1/applications/:id/status - CLIENT accepts application and unlocks mutual contact info', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/applications/${applicationId}/status`)
        .set('Authorization', `Bearer ${clientToken}`)
        .send({ status: 'ACCEPTED' })
        .expect(200);

      expect(res.body.application.status).toBe('ACCEPTED');
      expect(res.body).toHaveProperty('unlockedContactDetails');
      expect(res.body.unlockedContactDetails.caregiver).toHaveProperty('phone', '+573001112233');
      expect(res.body.unlockedContactDetails.caregiver).toHaveProperty('whatsappUrl');
    });
  });

  describe('5. Module 05-Contact-Requests', () => {
    it('POST /api/v1/contact-requests - CLIENT sends direct inquiry to caregiver', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/contact-requests')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          caregiverId,
          initialMessage: 'Hello Camila, would love to coordinate weekly care sessions directly.',
        })
        .expect(201);

      expect(res.body.status).toBe('PENDING');
      contactRequestId = res.body.id;
    });

    it('POST /api/v1/contact-requests - should reject duplicate active inquiry with 409', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/contact-requests')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          caregiverId,
          initialMessage: 'Sending duplicate inquiry before previous is resolved.',
        })
        .expect(409);
    });

    it('PATCH /api/v1/contact-requests/:id/respond - CAREGIVER accepts contact request and unlocks details', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/contact-requests/${contactRequestId}/respond`)
        .set('Authorization', `Bearer ${caregiverToken}`)
        .send({ status: 'ACCEPTED' })
        .expect(200);

      expect(res.body.contactRequest.status).toBe('ACCEPTED');
      expect(res.body).toHaveProperty('unlockedContactDetails');
    });

    it('GET /api/v1/contact-requests/:id - participant client sees revealed details', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/contact-requests/${contactRequestId}`)
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);

      expect(res.body.participant).toHaveProperty('phone', '+573001112233');
    });
  });

  describe('6. Module 06-Reviews & Atomic Metrics', () => {
    it('POST /api/v1/caregivers/:caregiverId/reviews - CLIENT posts review with verified prior service', async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/caregivers/${caregiverId}/reviews`)
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          rating: 5,
          comment: 'Outstanding caregiver! Extremely punctual, caring and attentive with my father.',
        })
        .expect(201);

      expect(res.body.rating).toBe(5);
    });

    it('POST /api/v1/caregivers/:caregiverId/reviews - should reject duplicate review with 409', async () => {
      await request(app.getHttpServer())
        .post(`/api/v1/caregivers/${caregiverId}/reviews`)
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          rating: 4,
          comment: 'Attempting to review a second time for the same caregiver engagement.',
        })
        .expect(409);
    });

    it('GET /api/v1/caregivers/:caregiverId/reviews - should list public reviews', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/caregivers/${caregiverId}/reviews?page=1&limit=10`)
        .expect(200);

      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].rating).toBe(5);
      expect(res.body.data[0].client).toHaveProperty('firstName', 'David');
    });

    it('GET /api/v1/caregivers/:id - caregiver public profile should reflect atomically recalculated rating', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/caregivers/${caregiverId}`)
        .expect(200);

      expect(res.body.totalReviews).toBe(1);
      expect(Number(res.body.ratingAverage)).toBe(5);
    });
  });

  describe('7. Module 07-Admin Moderation & Suspension', () => {
    beforeAll(async () => {
      // Seed admin directly in database
      const passwordHash = await bcrypt.hash('AdminSecret123!', 10);
      const userRepo = dataSource.getRepository(User);
      const admin = userRepo.create({
        email: 'system.admin@careconnect.com',
        password: passwordHash,
        firstName: 'System',
        lastName: 'Admin',
        phone: '+573110000000',
        role: UserRole.ADMIN,
        isActive: true,
      });
      await userRepo.save(admin);

      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: 'system.admin@careconnect.com',
          password: 'AdminSecret123!',
        });
      adminToken = loginRes.body.access_token;
    });

    it('GET /api/v1/admin/documents/pending - ADMIN views pending documents queue', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/documents/pending')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
    });

    it('PATCH /api/v1/admin/users/:id/status - ADMIN suspends caregiver account with ripple effect', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/admin/users/${caregiverId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          isActive: false,
          suspensionReason: 'Breach of professional safety regulations.',
        })
        .expect(200);

      expect(res.body.isActive).toBe(false);
      expect(res.body.suspensionReason).toBe('Breach of professional safety regulations.');
    });

    it('Suspended user session should be immediately rejected with 403 Forbidden', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${caregiverToken}`)
        .expect(403);
    });
  });

  describe('8. Bulk Operations (Batch Creation, Provisioning & Moderation)', () => {
    it('POST /api/v1/auth/bulk-register - should register multiple users in batch', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/bulk-register')
        .send({
          users: [
            {
              email: 'bulk.caregiver1@example.com',
              password: 'Password123!',
              firstName: 'Bulk',
              lastName: 'Caregiver1',
              phone: '+573007771122',
              role: UserRole.CAREGIVER,
            },
            {
              email: 'bulk.client1@example.com',
              password: 'Password123!',
              firstName: 'Bulk',
              lastName: 'Client1',
              phone: '+573007773344',
              role: UserRole.CLIENT,
            },
          ],
        })
        .expect(201);

      expect(res.body.count).toBe(2);
      expect(res.body.users).toHaveLength(2);
      expect(res.body.users[0]).not.toHaveProperty('password');
      expect(res.body.users[1]).not.toHaveProperty('password');
    });

    it('POST /api/v1/job-offers/bulk - CLIENT should create multiple job offers in a single transaction', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/job-offers/bulk')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({
          offers: [
            {
              title: 'Weekend elderly companion needed',
              description: 'Seeking a warm caregiver to accompany my grandmother during weekends.',
              careType: CareSpecialty.ELDERLY_CARE,
              locationCity: 'Bogota',
              locationZone: 'Usaquen',
              startDate: '2026-12-01',
              endDate: '2026-12-31',
              requiredSchedule: [
                { day: 'SATURDAY', shifts: ['MORNING'] },
              ],
              budgetMin: 35,
              budgetMax: 50,
            },
            {
              title: 'Weekday afternoon child tutoring and care',
              description: 'Looking for child care assistance with elementary school homework and snacks.',
              careType: CareSpecialty.CHILD_CARE,
              locationCity: 'Bogota',
              locationZone: 'Chapinero',
              startDate: '2026-12-05',
              endDate: '2026-12-25',
              requiredSchedule: [
                { day: 'MONDAY', shifts: ['AFTERNOON'] },
              ],
              budgetMin: 25,
              budgetMax: 40,
            },
          ],
        })
        .expect(201);

      expect(res.body.count).toBe(2);
      expect(res.body.jobOffers).toHaveLength(2);
      expect(res.body.jobOffers[0].status).toBe('OPEN');
      expect(res.body.jobOffers[1].status).toBe('OPEN');
    });

    it('POST /api/v1/admin/users/bulk - ADMIN should provision multiple users with role-specific setup', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/admin/users/bulk')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          users: [
            {
              email: 'admin.bulk.caregiver@example.com',
              password: 'Password123!',
              firstName: 'BulkAdmin',
              lastName: 'Caregiver',
              phone: '+573118889900',
              role: UserRole.CAREGIVER,
            },
            {
              email: 'admin.bulk.client@example.com',
              password: 'Password123!',
              firstName: 'BulkAdmin',
              lastName: 'Client',
              phone: '+573118889911',
              role: UserRole.CLIENT,
            },
          ],
        })
        .expect(201);

      expect(res.body.count).toBe(2);
      expect(res.body.users).toHaveLength(2);
      expect(res.body.users[0].email).toBe('admin.bulk.caregiver@example.com');
    });

    it('PATCH /api/v1/admin/documents/bulk-verify - ADMIN should batch verify documents', async () => {
      const pendingRes = await request(app.getHttpServer())
        .get('/api/v1/admin/documents/pending')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      if (pendingRes.body.length > 0) {
        const docToVerify = pendingRes.body[0];
        const res = await request(app.getHttpServer())
          .patch('/api/v1/admin/documents/bulk-verify')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            items: [
              {
                id: docToVerify.id,
                status: 'APPROVED',
              },
            ],
          })
          .expect(200);

        expect(res.body.count).toBe(1);
        expect(res.body.documents[0].verificationStatus).toBe('APPROVED');
      }
    });
  });

  describe('8. Module 08-Reports', () => {
    it('GET /api/v1/reports/client-modality - ADMIN should get modality report', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/reports/client-modality')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('totalOffers');
      expect(res.body).toHaveProperty('totalAcceptedServices');
      expect(res.body).toHaveProperty('categories');
      expect(Array.isArray(res.body.categories)).toBe(true);
      expect(res.body.categories.length).toBe(3);
    });

    it('GET /api/v1/reports/client-modality - non-admin (CLIENT) should receive 403 Forbidden', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/reports/client-modality')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(403);
    });

    it('GET /api/v1/reports/top-zones - ADMIN should retrieve top served zones ranking', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/reports/top-zones?limit=5')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('zones');
      expect(res.body).toHaveProperty('totalCompletedServices');
      expect(Array.isArray(res.body.zones)).toBe(true);
    });

    it('GET /api/v1/reports/summary - ADMIN should retrieve executive summary dashboard', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/reports/summary')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('totalJobOffers');
      expect(res.body).toHaveProperty('totalHiredServices');
      expect(res.body).toHaveProperty('modalityBreakdown');
      expect(res.body).toHaveProperty('topFiveZones');
    });
  });

  describe('9. Module 09-History', () => {
    it('GET /api/v1/history/client - CLIENT should view hired caregivers with duration and safe data', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/history/client')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      if (res.body.data.length > 0) {
        const item = res.body.data[0];
        expect(item).toHaveProperty('contractId');
        expect(item).toHaveProperty('offerTitle');
        expect(item).toHaveProperty('timeframe');
        expect(item.timeframe).toHaveProperty('durationDays');
        expect(item.timeframe).toHaveProperty('durationFormatted');
        expect(item.timeframe).toHaveProperty('status');
        expect(item).toHaveProperty('caregiver');
        expect(item.caregiver).toHaveProperty('firstName');
        expect(item.caregiver).not.toHaveProperty('password');
        expect(item.caregiver).not.toHaveProperty('resetPasswordToken');
      }
    });

    it('GET /api/v1/history/client - CAREGIVER should be rejected with 403 Forbidden', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/history/client')
        .set('Authorization', `Bearer ${caregiverToken}`)
        .expect(403);
    });

    it('PATCH /api/v1/admin/users/:id/status - ADMIN reactivates caregiver account', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/admin/users/${caregiverId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: true })
        .expect(200);

      expect(res.body.isActive).toBe(true);
    });

    it('GET /api/v1/history/caregiver - CAREGIVER should view clients worked with and safe data', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/history/caregiver')
        .set('Authorization', `Bearer ${caregiverToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      if (res.body.data.length > 0) {
        const item = res.body.data[0];
        expect(item).toHaveProperty('contractId');
        expect(item).toHaveProperty('timeframe');
        expect(item).toHaveProperty('client');
        expect(item.client).toHaveProperty('firstName');
        expect(item.client).not.toHaveProperty('password');
      }
    });

    it('GET /api/v1/history/caregiver - CLIENT should be rejected with 403 Forbidden', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/history/caregiver')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(403);
    });

    it('GET /api/v1/history/my-history - should dynamically return history for CLIENT', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/history/my-history')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
    });

    it('GET /api/v1/history/my-history - should dynamically return history for CAREGIVER', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/history/my-history')
        .set('Authorization', `Bearer ${caregiverToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
    });

    it('GET /api/v1/history/my-history - ADMIN should be rejected with 403 Forbidden', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/history/my-history')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });
  });

  describe('13. Workshop Compliance (2FA, Logout Invalidation, Admin Role Management & DB Seed)', () => {
    let workshopUserToken = '';
    let workshopUserId = '';
    let twoFactorSecret = '';
    let twoFactorChallengeToken = '';

    const workshopUserData = {
      email: 'workshop-user@example.com',
      password: 'Password123!',
      firstName: 'Workshop',
      lastName: 'Tester',
      phone: '+573209998877',
      role: UserRole.CLIENT,
    };

    it('POST /api/v1/auth/register - should register a client for workshop testing', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send(workshopUserData)
        .expect(201);

      expect(res.body).toHaveProperty('id');
      workshopUserId = res.body.id;
    });

    it('POST /api/v1/auth/login - should log in workshop test user', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: workshopUserData.email,
          password: workshopUserData.password,
        })
        .expect(200);

      expect(res.body).toHaveProperty('access_token');
      workshopUserToken = res.body.access_token;
    });

    it('POST /api/v1/auth/2fa/generate - should generate 2FA secret and otpauthUrl', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/2fa/generate')
        .set('Authorization', `Bearer ${workshopUserToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('secret');
      expect(res.body).toHaveProperty('otpauthUrl');
      expect(res.body.otpauthUrl).toContain('otpauth://totp/');
      twoFactorSecret = res.body.secret;
    });

    it('POST /api/v1/auth/2fa/enable - should reject invalid 2FA code with 400', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/2fa/enable')
        .set('Authorization', `Bearer ${workshopUserToken}`)
        .send({ code: '000000' })
        .expect(400);
    });

    it('POST /api/v1/auth/2fa/enable - should enable 2FA with valid TOTP code', async () => {
      const validCode = generateTotp(twoFactorSecret);
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/2fa/enable')
        .set('Authorization', `Bearer ${workshopUserToken}`)
        .send({ code: validCode })
        .expect(200);

      expect(res.body.isTwoFactorEnabled).toBe(true);
    });

    it('POST /api/v1/auth/login - should require 2FA challenge when 2FA is enabled', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: workshopUserData.email,
          password: workshopUserData.password,
        })
        .expect(200);

      expect(res.body.isTwoFactorRequired).toBe(true);
      expect(res.body.email).toBe(workshopUserData.email);
      expect(res.body).toHaveProperty('challengeToken');
      twoFactorChallengeToken = res.body.challengeToken;
      expect(res.body).not.toHaveProperty('access_token');
    });

    it('POST /api/v1/auth/2fa/authenticate - should reject request without challengeToken or password with 401', async () => {
      const validCode = generateTotp(twoFactorSecret);
      await request(app.getHttpServer())
        .post('/api/v1/auth/2fa/authenticate')
        .send({
          email: workshopUserData.email,
          code: validCode,
        })
        .expect(401);
    });

    it('POST /api/v1/auth/2fa/authenticate - should exchange valid 2FA code for JWT access token', async () => {
      const validCode = generateTotp(twoFactorSecret);
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/2fa/authenticate')
        .send({
          email: workshopUserData.email,
          code: validCode,
          challengeToken: twoFactorChallengeToken,
        })
        .expect(200);

      expect(res.body).toHaveProperty('access_token');
      expect(res.body.user.email).toBe(workshopUserData.email);
      workshopUserToken = res.body.access_token;
    });

    it('POST /api/v1/auth/2fa/disable - should disable 2FA with valid code', async () => {
      const validCode = generateTotp(twoFactorSecret);
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/2fa/disable')
        .set('Authorization', `Bearer ${workshopUserToken}`)
        .send({ code: validCode })
        .expect(200);

      expect(res.body.isTwoFactorEnabled).toBe(false);
    });

    it('POST /api/v1/auth/logout - should log out and invalidate existing session token', async () => {
      // 1. Verify token works before logout
      await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${workshopUserToken}`)
        .expect(200);

      // 2. Perform logout
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${workshopUserToken}`)
        .expect(200);

      expect(res.body.message).toBe('Successfully logged out');

      // 3. Verify same token is now rejected with 401 Unauthorized
      await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${workshopUserToken}`)
        .expect(401);
    });

    it('PATCH /api/v1/admin/users/:id/role - ADMIN updates user role to CAREGIVER and seeds profile', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/admin/users/${workshopUserId}/role`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: UserRole.CAREGIVER })
        .expect(200);

      expect(res.body.id).toBe(workshopUserId);
      expect(res.body.role).toBe(UserRole.CAREGIVER);
    });

    it('PATCH /api/v1/admin/users/:id/role - should reject demoting the last admin with 400', async () => {
      const adminProfile = await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      await request(app.getHttpServer())
        .patch(`/api/v1/admin/users/${adminProfile.body.id}/role`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ role: UserRole.CLIENT })
        .expect(400);
    });

    it('GET /api/v1/seed/status - public status reports not executed before initial seed', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/seed/status')
        .expect(200);

      expect(res.body.alreadyExecuted).toBe(false);
      expect(res.body.executedAt).toBeNull();
    });

    it('GET /api/v1/seed - public URL seeds database on first open without authentication', async () => {
      const firstRes = await request(app.getHttpServer())
        .get('/api/v1/seed')
        .expect(200);

      expect(firstRes.body.alreadyExecuted).toBe(false);
      expect(firstRes.body.executed).toBe(true);
      expect(firstRes.body.executedAt).toBeTruthy();
      expect(firstRes.body.counts.caregivers).toBeGreaterThanOrEqual(2);
      expect(firstRes.body.counts.clients).toBeGreaterThanOrEqual(2);
      expect(firstRes.body.counts.jobOffers).toBeGreaterThanOrEqual(2);

      const secondRes = await request(app.getHttpServer())
        .get('/api/v1/seed')
        .expect(200);

      expect(secondRes.body.alreadyExecuted).toBe(true);
      expect(secondRes.body.executed).toBe(false);
      expect(secondRes.body.executedAt).toBe(firstRes.body.executedAt);

      const statusRes = await request(app.getHttpServer())
        .get('/api/v1/seed/status')
        .expect(200);

      expect(statusRes.body.alreadyExecuted).toBe(true);
      expect(statusRes.body.executedAt).toBe(firstRes.body.executedAt);
    });

    it('POST /api/v1/admin/seed - non-admin should be rejected with 403 Forbidden', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/admin/seed')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(403);
    });

    it('POST /api/v1/admin/seed - ADMIN seeds database with full records', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/admin/seed')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('counts');
      expect(res.body.counts.caregivers).toBe(2);
      expect(res.body.counts.clients).toBe(2);
      expect(res.body.counts.jobOffers).toBeGreaterThanOrEqual(2);
      expect(res.body.counts.applications).toBeGreaterThanOrEqual(2);
      expect(res.body.counts.contactRequests).toBeGreaterThanOrEqual(2);
      expect(res.body.counts.reviews).toBeGreaterThanOrEqual(1);
    });
  });

  describe('14. Caregiver Verification Flow & Admin User Banning (E2E)', () => {
    let verifyCaregiverToken = '';
    let verifyCaregiverProfileId = '';
    let firstDocId = '';
    let secondDocId = '';
    let banClientId = '';
    let banClientToken = '';
    const uploadedPathsToCleanup: string[] = [];

    const pdfBytes1 = Buffer.from(
      '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n',
      'utf8',
    );
    const pdfBytes2 = Buffer.from(
      '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n%%EOF\n',
      'utf8',
    );

    afterAll(() => {
      const uploadsRoot = path.resolve('./uploads/documents');
      for (const fileUrl of uploadedPathsToCleanup) {
        const safeName = path.basename(fileUrl);
        const fullPath = path.resolve(uploadsRoot, safeName);
        if (fullPath.startsWith(uploadsRoot + path.sep) && fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      }
    });

    it('should allow caregiver registration without uploading documents (optional)', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: 'e2e-verify-caregiver@example.com',
          password: 'Password123!',
          firstName: 'Laura',
          lastName: 'Torres',
          phone: '+573009998877',
          role: UserRole.CAREGIVER,
        })
        .expect(201);

      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: 'e2e-verify-caregiver@example.com',
          password: 'Password123!',
        })
        .expect(200);

      verifyCaregiverToken = loginRes.body.access_token;

      const profileRes = await request(app.getHttpServer())
        .get('/api/v1/caregivers/me')
        .set('Authorization', `Bearer ${verifyCaregiverToken}`)
        .expect(200);

      verifyCaregiverProfileId = profileRes.body.id;
      expect(profileRes.body.isDocumentVerified).toBe(false);
      expect(profileRes.body.verificationStatus).toBe('UNVERIFIED');
      expect(profileRes.body.documents).toEqual([]);
    });

    it('POST /api/v1/caregivers/me/documents - should upload real multipart PDF and transition to PENDING', async () => {
      const uploadRes = await request(app.getHttpServer())
        .post('/api/v1/caregivers/me/documents')
        .set('Authorization', `Bearer ${verifyCaregiverToken}`)
        .field('documentType', 'ID_CARD')
        .attach('file', pdfBytes1, 'cedula_laura.pdf')
        .expect(201);

      firstDocId = uploadRes.body.id;
      uploadedPathsToCleanup.push(uploadRes.body.fileUrl);
      expect(uploadRes.body.originalName).toBe('cedula_laura.pdf');
      expect(uploadRes.body.mimeType).toBe('application/pdf');
      expect(uploadRes.body.verificationStatus).toBe('PENDING');

      const profileRes = await request(app.getHttpServer())
        .get('/api/v1/caregivers/me')
        .set('Authorization', `Bearer ${verifyCaregiverToken}`)
        .expect(200);

      expect(profileRes.body.verificationStatus).toBe('PENDING');
      expect(profileRes.body.isDocumentVerified).toBe(false);
    });

    it('GET /api/v1/admin/verifications - ADMIN lists verification requests with metadata', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/verifications')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const entry = res.body.find(
        (item: { caregiverProfileId: string }) =>
          item.caregiverProfileId === verifyCaregiverProfileId,
      );
      expect(entry).toBeDefined();
      expect(entry.verificationStatus).toBe('PENDING');
      expect(entry.documents.length).toBeGreaterThanOrEqual(1);
    });

    it('GET /api/v1/admin/documents/:id/download - enforces admin auth and streams real file bytes', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/admin/documents/${firstDocId}/download`)
        .expect(401);

      await request(app.getHttpServer())
        .get(`/api/v1/admin/documents/${firstDocId}/download`)
        .set('Authorization', `Bearer ${verifyCaregiverToken}`)
        .expect(403);

      const res = await request(app.getHttpServer())
        .get(`/api/v1/admin/documents/${firstDocId}/download`)
        .set('Authorization', `Bearer ${adminToken}`)
        .buffer(true)
        .parse((resStream, callback) => {
          const chunks: Buffer[] = [];
          resStream.on('data', (chunk: Buffer) => chunks.push(chunk));
          resStream.on('end', () => callback(null, Buffer.concat(chunks)));
        })
        .expect(200);

      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.headers['content-disposition']).toContain('attachment');
      expect(res.headers['content-disposition']).toContain('cedula_laura.pdf');
      expect(Buffer.compare(res.body, pdfBytes1)).toBe(0);
    });

    it('PATCH /api/v1/admin/verifications/:id - denying keeps caregiver unverified with Spanish message and allows re-upload', async () => {
      const rejectRes = await request(app.getHttpServer())
        .patch(`/api/v1/admin/verifications/${verifyCaregiverProfileId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'REJECTED' })
        .expect(200);

      expect(rejectRes.body.isDocumentVerified).toBe(false);
      expect(rejectRes.body.verificationStatus).toBe('REJECTED');
      expect(rejectRes.body.verificationMessage).toBe(
        'La verificación no pasó. Por favor revisa tus documentos y vuelve a subirlos.',
      );

      const profileAfterReject = await request(app.getHttpServer())
        .get('/api/v1/caregivers/me')
        .set('Authorization', `Bearer ${verifyCaregiverToken}`)
        .expect(200);

      expect(profileAfterReject.body.isDocumentVerified).toBe(false);
      expect(profileAfterReject.body.verificationStatus).toBe('REJECTED');
      expect(profileAfterReject.body.verificationMessage).toBe(
        'La verificación no pasó. Por favor revisa tus documentos y vuelve a subirlos.',
      );

      const reuploadRes = await request(app.getHttpServer())
        .post('/api/v1/caregivers/me/documents')
        .set('Authorization', `Bearer ${verifyCaregiverToken}`)
        .field('documentType', 'ID_CARD')
        .attach('file', pdfBytes2, 'cedula_corregida.pdf')
        .expect(201);

      secondDocId = reuploadRes.body.id;
      uploadedPathsToCleanup.push(reuploadRes.body.fileUrl);
      expect(secondDocId).toBeDefined();

      const profileAfterReupload = await request(app.getHttpServer())
        .get('/api/v1/caregivers/me')
        .set('Authorization', `Bearer ${verifyCaregiverToken}`)
        .expect(200);

      expect(profileAfterReupload.body.verificationStatus).toBe('PENDING');
      expect(profileAfterReupload.body.verificationMessage).toBeNull();
    });

    it('PATCH /api/v1/admin/verifications/:id - approving verifies caregiver and blocks further uploads', async () => {
      const approveRes = await request(app.getHttpServer())
        .patch(`/api/v1/admin/verifications/${verifyCaregiverProfileId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'APPROVED' })
        .expect(200);

      expect(approveRes.body.isDocumentVerified).toBe(true);
      expect(approveRes.body.verificationStatus).toBe('APPROVED');
      expect(approveRes.body.verificationMessage).toBeNull();

      const blockedUploadRes = await request(app.getHttpServer())
        .post('/api/v1/caregivers/me/documents')
        .set('Authorization', `Bearer ${verifyCaregiverToken}`)
        .field('documentType', 'CRIMINAL_RECORD')
        .attach('file', pdfBytes1, 'extra.pdf')
        .expect(403);

      expect(blockedUploadRes.body.message).toBe(
        'Tu cuenta ya está verificada. No puedes subir nuevos documentos.',
      );
    });

    it('Admin user listing, self-ban protection, banning login & active session rejection, and unblocking', async () => {
      const regClient = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({
          email: 'e2e-ban-client@example.com',
          password: 'Password123!',
          firstName: 'Mateo',
          lastName: 'Vargas',
          phone: '+573001119988',
          role: UserRole.CLIENT,
        })
        .expect(201);

      banClientId = regClient.body.id;

      const loginClient = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: 'e2e-ban-client@example.com',
          password: 'Password123!',
        })
        .expect(200);
      banClientToken = loginClient.body.access_token;

      const usersRes = await request(app.getHttpServer())
        .get('/api/v1/admin/users?limit=100')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(usersRes.body.data.some((u: { id: string }) => u.id === banClientId)).toBe(true);
      expect(usersRes.body.data.some((u: { role: string }) => u.role === UserRole.CAREGIVER)).toBe(true);

      const adminMe = await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      await request(app.getHttpServer())
        .patch(`/api/v1/admin/users/${adminMe.body.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: false, suspensionReason: 'Self ban test' })
        .expect(403);

      await request(app.getHttpServer())
        .patch(`/api/v1/admin/users/${banClientId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: false, suspensionReason: 'Comportamiento inapropiado' })
        .expect(200);

      const bannedLogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: 'e2e-ban-client@example.com',
          password: 'Password123!',
        })
        .expect(403);

      expect(bannedLogin.body.message).toBe(
        'Tu cuenta está vetada. Por favor, comunícate con el administrador.',
      );

      const bannedSession = await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${banClientToken}`)
        .expect(403);

      expect(bannedSession.body.message).toBe(
        'Tu cuenta está vetada. Por favor, comunícate con el administrador.',
      );

      await request(app.getHttpServer())
        .patch(`/api/v1/admin/users/${banClientId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: true })
        .expect(200);

      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({
          email: 'e2e-ban-client@example.com',
          password: 'Password123!',
        })
        .expect(200);
    });
  });
});
