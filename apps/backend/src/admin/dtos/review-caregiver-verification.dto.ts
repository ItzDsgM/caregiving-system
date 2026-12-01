import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VerificationStatus } from '../../common/enums/verification-status.enum';

export class ReviewCaregiverVerificationDto {
  @ApiProperty({
    description: 'Caregiver verification decision (APPROVED = Permitir, REJECTED = No permitir)',
    enum: [VerificationStatus.APPROVED, VerificationStatus.REJECTED],
    example: VerificationStatus.APPROVED,
  })
  @IsIn([VerificationStatus.APPROVED, VerificationStatus.REJECTED], {
    message: 'status must be either APPROVED or REJECTED',
  })
  status: VerificationStatus.APPROVED | VerificationStatus.REJECTED;

  @ApiPropertyOptional({
    description:
      'Optional admin notes or rejection reason (max 500 characters). If omitted on rejection, a clear Spanish message is persisted.',
    example: 'La imagen de la cédula está borrosa.',
    maxLength: 500,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'adminNotes cannot exceed 500 characters' })
  adminNotes?: string;
}
