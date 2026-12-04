import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeGithubSubmissionUrl } from '../src/lib/utils';
import { VALIDATION } from '../src/types';

test('turns a plain username or handle into the same GitHub profile URL', () => {
  for (const value of ['  @CaBsCrypto ', 'CaBsCrypto']) {
    assert.equal(normalizeGithubSubmissionUrl(value), 'https://github.com/CaBsCrypto');
  }
});

test('keeps existing profile and repository links and supplies missing https', () => {
  for (const value of ['https://github.com/octocat', 'https://github.com/octocat/Hello-World', 'github.com/octocat/Hello-World']) {
    assert.equal(normalizeGithubSubmissionUrl(value), value.startsWith('https://') ? value : 'https://' + value);
  }
});

test('leaves an empty optional field blank and invalid entries fail URL validation', () => {
  assert.equal(normalizeGithubSubmissionUrl('  '), '');
  for (const value of ['@', '@octo cat', '@bad--name', '@' + 'a'.repeat(40), 'https://github.com.evil.test/octocat']) {
    assert.equal(VALIDATION.GITHUB_URL_PATTERN.test(normalizeGithubSubmissionUrl(value)), false, value);
  }
});
