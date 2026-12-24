import { registerDecorator, type ValidationArguments } from 'class-validator';

/** Requires a date to be earlier than another date, when both are present. */
export function IsBefore(otherProperty: string): PropertyDecorator {
  return (target, propertyName) =>
    registerDecorator({
      name: 'isBefore',
      target: target.constructor,
      propertyName: String(propertyName),
      constraints: [otherProperty],
      options: { message: `$property must be before ${otherProperty}` },
      validator: {
        validate(value: unknown, { object }: ValidationArguments) {
          const other: unknown = Reflect.get(object, otherProperty);
          return (
            !(value instanceof Date) ||
            !(other instanceof Date) ||
            value < other
          );
        },
      },
    });
}
