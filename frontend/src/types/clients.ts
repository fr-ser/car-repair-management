import dayjs from 'dayjs';

export interface CreateClientRequest {
  firstName?: string | null;
  lastName?: string | null;
  company?: string | null;
  street?: string | null;
  postalCode?: string | null;
  city?: string | null;
  landline?: string | null;
  phoneNumber?: string | null;
  email?: string | null;
  birthday?: string | null;
  comment?: string | null;
}

type ClientFormField<V = string | dayjs.Dayjs | null> = {
  value: V;
  errorMessage?: string;
};

export interface ClientForm {
  firstName: ClientFormField;
  lastName: ClientFormField;
  company: ClientFormField;
  street: ClientFormField;
  postalCode: ClientFormField;
  city: ClientFormField;
  landline: ClientFormField;
  phoneNumber: ClientFormField;
  email: ClientFormField;
  birthday: ClientFormField<dayjs.Dayjs | null>;
  comment: ClientFormField;
}
