import { NotFoundException } from '@nestjs/common';
import { API_ERROR_CODES } from '@devlab/contracts';

export function projectNotFoundException() {
  return new NotFoundException({
    statusCode: 404,
    code: API_ERROR_CODES.PROJECT_NOT_FOUND,
    message: 'Project not found',
  });
}

export function taskNotFoundException() {
  return new NotFoundException({
    statusCode: 404,
    code: API_ERROR_CODES.TASK_NOT_FOUND,
    message: 'Task not found',
  });
}

export function userNotFoundException() {
  return new NotFoundException({
    statusCode: 404,
    code: API_ERROR_CODES.USER_NOT_FOUND,
    message: 'User not found',
  });
}

export function assigneeNotMemberException() {
  return new NotFoundException({
    statusCode: 404,
    code: API_ERROR_CODES.ASSIGNEE_NOT_MEMBER,
    message: 'Assignee is not a member of this project',
  });
}
