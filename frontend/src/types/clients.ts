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

type ClientFormField = {
  value: string;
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
  comment: ClientFormField;
}
