import { applyDecorators } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiResponse,
} from '@nestjs/swagger';
import {
  API_ERROR_ENVELOPE_REF,
  HEALTH_UNAVAILABLE_SCHEMA,
  REQUEST_ID_RESPONSE_HEADER,
} from './api-error.openapi';

type ResponseDecorator = MethodDecorator & ClassDecorator;

function errorResponse(status: number, description: string): ResponseDecorator {
  return ApiResponse({
    status,
    description,
    headers: REQUEST_ID_RESPONSE_HEADER,
    content: {
      'application/json': { schema: API_ERROR_ENVELOPE_REF },
    },
  });
}

export const ApiBadRequestError = () =>
  errorResponse(400, 'Validation failed or the request body is malformed');

export const ApiUnauthorizedError = () =>
  errorResponse(401, 'Authentication or CSRF validation failed');

export const ApiForbiddenError = () =>
  errorResponse(403, 'The authenticated caller is not allowed to use this resource');

export const ApiNotFoundError = () =>
  errorResponse(404, 'The resource was not found or is hidden from the caller');

export const ApiConflictError = () =>
  errorResponse(409, 'The request conflicts with existing unique or completed state');

export const ApiPayloadTooLargeError = () =>
  errorResponse(413, 'The request body or uploaded file exceeds the size limit');

export const ApiUnsupportedMediaTypeError = () =>
  errorResponse(415, 'The Content-Type is not supported for this endpoint');

export const ApiInternalError = () => errorResponse(500, 'Unexpected server error');

export function ApiHealthUnavailable(description: string): ResponseDecorator {
  return ApiResponse({
    status: 503,
    description,
    headers: {
      ...REQUEST_ID_RESPONSE_HEADER,
      'Cache-Control': { schema: { type: 'string', enum: ['no-store'] } },
    },
    content: {
      'application/json': { schema: HEALTH_UNAVAILABLE_SCHEMA },
    },
  });
}

export function ApiAuthenticatedErrors(): ResponseDecorator {
  return applyDecorators(ApiUnauthorizedError(), ApiInternalError());
}

export function ApiAdminErrors(): ResponseDecorator {
  return applyDecorators(ApiAuthenticatedErrors(), ApiForbiddenError());
}

export function ApiMemberReadErrors(): ResponseDecorator {
  return applyDecorators(ApiAuthenticatedErrors(), ApiNotFoundError());
}

export function ApiJsonWriteErrors(): ResponseDecorator {
  return applyDecorators(
    ApiAuthenticatedErrors(),
    ApiBadRequestError(),
    ApiPayloadTooLargeError(),
    ApiUnsupportedMediaTypeError(),
  );
}

export function ApiPublicWriteErrors(): ResponseDecorator {
  return applyDecorators(
    ApiBadRequestError(),
    ApiUnauthorizedError(),
    ApiPayloadTooLargeError(),
    ApiUnsupportedMediaTypeError(),
    ApiInternalError(),
  );
}

export const ApiOkJson = (description: string) => ApiOkResponse({ description });
export const ApiCreatedJson = (description: string) => ApiCreatedResponse({ description });
export const ApiEmptySuccess = (description: string) => ApiNoContentResponse({ description });
