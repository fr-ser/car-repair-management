import { createContext } from 'react';

export interface ConfirmationOptions {
  message: string;
  title?: string;
  confirmText?: string;
  cancelText?: string;
  /** Focuses the cancel button, so that pressing Enter by accident does no harm */
  isCancelFocused?: boolean;
}

export interface ConfirmationContextType {
  confirm: (options: ConfirmationOptions) => Promise<boolean>;
}

// the texts of the buttons default to the translations of "confirm" and "cancel"
export const DEFAULT_OPTIONS: ConfirmationOptions = {
  title: '', // Empty by default
  message: '', // Will be overridden
};

export const ConfirmationContext = createContext<
  ConfirmationContextType | undefined
>(undefined);
