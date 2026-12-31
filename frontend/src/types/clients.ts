import { FormField } from './forms';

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
  comment?: string | null;
}

export interface ClientForm {
  firstName: FormField;
  lastName: FormField;
  company: FormField;
  street: FormField;
  postalCode: FormField;
  city: FormField;
  landline: FormField;
  phoneNumber: FormField;
  email: FormField;
  comment: FormField;
}
