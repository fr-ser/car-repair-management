import { FormField } from './forms';

export type CreateArticleRequest = {
  id: string;
  description: string;
  price: string;
  amount?: string | null;
};

export type UpdateArticleRequest = Partial<CreateArticleRequest>;

export type ArticleForm = {
  id: FormField;
  description: FormField;
  price: FormField;
  amount: FormField;
};
