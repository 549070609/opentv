import assert from 'node:assert/strict';
import test from 'node:test';
import { NodeValidationError } from '../shared/node-validation.ts';
import { parseWorkflowScope } from '../shared/workflow-scope.ts';
import { VideoPendingError } from '../server/providers/errors.ts';
import { OpenDesignMediaError, VideoSubmissionUnknownError } from '../server/providers/opendesign.ts';
import { failureReason } from '../server/workflows/recovery.ts';

test('workflow reasons preserve billing, authentication, policy, network and unknown submissions', () => {
  assert.equal(failureReason(new NodeValidationError('Missing input')), 'input');
  assert.equal(failureReason(new OpenDesignMediaError('image', 402, '')), 'balance');
  assert.equal(failureReason(new OpenDesignMediaError('image', 401, '')), 'login');
  assert.equal(failureReason(new Error('network timeout')), 'network');
  assert.equal(failureReason(new OpenDesignMediaError('image', 403, 'input_image_rejected')), 'policy');
  assert.equal(failureReason(new Error('HTTP 503')), 'provider');
  assert.equal(failureReason(new OpenDesignMediaError('image', 409, 'request_state_unknown')), 'order');
  assert.equal(failureReason(new VideoSubmissionUnknownError()), 'order');
  assert.equal(failureReason(new VideoPendingError('task', 'needs_reconciliation')), 'order');
  assert.throws(() => parseWorkflowScope({ all: true, retryOf: 'run' }));
  assert.throws(() => parseWorkflowScope({ nodeIds: ['a'], retryOf: 'run', confirmation: {} }));
  assert.throws(() => parseWorkflowScope({ nodeIds: ['a'], retryOf: '' }));
});
