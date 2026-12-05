import {
  ValidateBy,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  buildMessage,
  registerDecorator,
} from 'class-validator';

@ValidatorConstraint({ name: 'requireOneOf', async: false })
export class RequireOneOfConstraint implements ValidatorConstraintInterface {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  validate(value: any, args: ValidationArguments) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const object = args.object as Record<string, any>;
    const fields = args.constraints as string[];

    return fields.some((field) => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      const fieldValue = object[field];
      return (
        fieldValue !== undefined && fieldValue !== null && fieldValue !== ''
      );
    });
  }

  defaultMessage(args: ValidationArguments) {
    const fields = args.constraints.join(', ');
    return `At least one of these fields (${fields}) must be provided`;
  }
}

export function RequireOneOf(
  fields: string[],
  validationOptions?: ValidationOptions,
) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return function (target: any) {
    registerDecorator({
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      target: target,
      propertyName: 'requireOneOfValidation',
      options: validationOptions,
      constraints: fields,
      validator: RequireOneOfConstraint,
    });
  };
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Checks that a value is a valid calendar date in the format "YYYY-MM-DD". */
export function isIsoDate(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return false;

  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Validates that a property is a calendar date in the format "YYYY-MM-DD". */
export function IsIsoDate(validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isIsoDate',
      validator: {
        validate: (value) => isIsoDate(value),
        defaultMessage: buildMessage(
          (eachPrefix) =>
            `${eachPrefix}$property must be a valid date in the format YYYY-MM-DD`,
          validationOptions,
        ),
      },
    },
    validationOptions,
  );
}
