import dayjs from 'dayjs';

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

type CarFormField<V = string | number | dayjs.Dayjs | null> = {
  required?: true;
  value: V;
  errorMessage?: string;
};

export interface CarForm {
  licensePlate: CarFormField;
  model: CarFormField;
  manufacturer: CarFormField;
  firstRegistration: CarFormField<dayjs.Dayjs | null>;
  color: CarFormField;
  engineCapacity: CarFormField;
  comment: CarFormField;
  fuelType: CarFormField;
  enginePower: CarFormField;
  oilChangeDate: CarFormField<dayjs.Dayjs | null>;
  oilChangeKm: CarFormField<string>;
  tires: CarFormField<string>;
  inspectionDate: CarFormField<dayjs.Dayjs | null>;
  vin: CarFormField;
  timingBeltKm: CarFormField<string>;
  timingBeltDate: CarFormField<dayjs.Dayjs | null>;
  documentField2: CarFormField;
  documentField3: CarFormField;
  clientId: CarFormField<number | null>;
}
