import dayjs from 'dayjs';

import { FormField } from './forms';

export interface CreateCarRequest {
  licensePlate: string;
  model: string;
  manufacturer: string;
  firstRegistration?: string | null;
  color?: string | null;
  engineCapacity?: string | null;
  comment?: string | null;
  fuelType?: string | null;
  enginePower?: string | null;
  oilChangeDate?: string | null;
  oilChangeKm?: number | null;
  tires?: string | null;
  inspectionDate?: string | null;
  vin?: string | null;
  timingBeltKm?: number | null;
  timingBeltDate?: string | null;
  documentField2?: string | null;
  documentField3?: string | null;
  clientId?: number | null;
}

export type UpdateCarRequest = Partial<CreateCarRequest>;

export interface CarForm {
  licensePlate: FormField;
  model: FormField;
  manufacturer: FormField;
  firstRegistration: FormField<dayjs.Dayjs | null>;
  color: FormField;
  engineCapacity: FormField;
  comment: FormField;
  fuelType: FormField;
  enginePower: FormField;
  oilChangeDate: FormField<dayjs.Dayjs | null>;
  oilChangeKm: FormField;
  tires: FormField;
  inspectionDate: FormField<dayjs.Dayjs | null>;
  vin: FormField;
  timingBeltKm: FormField;
  timingBeltDate: FormField<dayjs.Dayjs | null>;
  documentField2: FormField;
  documentField3: FormField;
  clientId: FormField<number | null>;
}
