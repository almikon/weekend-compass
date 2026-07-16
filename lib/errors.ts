export type ApplicationErrorCode =
  | "VALIDATION_ERROR"
  | "PROVIDER_TIMEOUT"
  | "PROVIDER_RATE_LIMIT"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_AUTHORIZATION"
  | "INVALID_PROVIDER_RESPONSE"
  | "REQUEST_CANCELLED"
  | "FORECAST_UNAVAILABLE";

export class ApplicationError extends Error {
  constructor(
    public readonly code: ApplicationErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ApplicationError";
  }
}

export class InputValidationError extends ApplicationError {
  constructor(
    message: string,
    public readonly details: unknown[] = [],
    options?: ErrorOptions,
  ) {
    super("VALIDATION_ERROR", message, options);
    this.name = "InputValidationError";
  }
}

export class ProviderError extends ApplicationError {
  constructor(
    code: Exclude<ApplicationErrorCode, "VALIDATION_ERROR">,
    message: string,
    public readonly provider: string,
    options?: ErrorOptions,
  ) {
    super(code, message, options);
    this.name = "ProviderError";
  }
}

export class ForecastUnavailableError extends ApplicationError {
  constructor(public readonly dates: string[]) {
    super("FORECAST_UNAVAILABLE", `Прогноз недоступен для дат: ${dates.join(", ")}`);
    this.name = "ForecastUnavailableError";
  }
}
