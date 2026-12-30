import {
  ValidateBy,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  buildMessage,
  isNumberString,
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
// guards against typos like "0019-04-04" or "2222-12-19"
export const MIN_DATE_YEAR = 1900;
export const MAX_DATE_YEAR = 2100;

/**
 * Checks that a value is a valid calendar date in the format "YYYY-MM-DD"
 * with a year between MIN_DATE_YEAR and MAX_DATE_YEAR.
 */
export function isIsoDate(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return false;

  const [year, month, day] = match.slice(1).map(Number);
  if (year < MIN_DATE_YEAR || year > MAX_DATE_YEAR) return false;

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Validates that a property is a calendar date in the format "YYYY-MM-DD" (see isIsoDate). */
export function IsIsoDate(validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isIsoDate',
      validator: {
        validate: (value) => isIsoDate(value),
        defaultMessage: buildMessage(
          (eachPrefix) =>
            `${eachPrefix}$property must be a valid date in the format YYYY-MM-DD between ${MIN_DATE_YEAR} and ${MAX_DATE_YEAR}`,
          validationOptions,
        ),
      },
    },
    validationOptions,
  );
}

/** Validates that a property is a percentage from 0 to 100, as a decimal number in a string */
export function IsPercentString(validationOptions?: ValidationOptions) {
  return ValidateBy(
    {
      name: 'isPercentString',
      validator: {
        validate: (value) =>
          isNumberString(value) && Number(value) >= 0 && Number(value) <= 100,
        defaultMessage: buildMessage(
          (eachPrefix) =>
            `${eachPrefix}$property must be a number from 0 to 100`,
          validationOptions,
        ),
      },
    },
    validationOptions,
  );
}

/**
 * For `@Transform` of a boolean query param: query params arrive as strings,
 * so 'false' would otherwise become true with implicit conversion
 */
export const queryParamToBoolean = ({
  obj,
  key,
}: {
  obj: Record<string, unknown>;
  key: string;
}) => obj[key] === true || obj[key] === 'true' || obj[key] === '1';
