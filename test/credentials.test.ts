import { describe, expect, it } from 'vitest';

import { parseExtraFields, runScript } from '../nodes/PlaywrightAutomation/actions/script';

// `runScript` only forwards these two into the sandbox, so empty stand-ins are enough.
const page = {} as never;
const context = {} as never;

describe('site credentials', () => {
	it('exposes the credential to the script scope', async () => {
		const result = await runScript(
			page,
			context,
			'return { user: credentials.username, keys: Object.keys(credentials.fields) };',
			{ username: 'user-id', password: 'pin', fields: { username: 'user-id', password: 'pin' } },
		);

		expect(result.success).toBe(true);
		expect(result.returnValue).toEqual({ user: 'user-id', keys: ['username', 'password'] });
	});

	it('leaves credentials undefined when no credential is attached', async () => {
		const result = await runScript(page, context, 'return typeof credentials;');

		expect(result.returnValue).toBe('undefined');
	});

	it('parses extra fields, ignoring comments, blanks and junk lines', () => {
		const raw = '# optional\n\n a=1 \r\nb = 2\nno-separator\n=3\n';

		expect(parseExtraFields(raw)).toEqual({ a: '1', b: '2' });
	});

	it('returns an empty object for missing extra fields', () => {
		expect(parseExtraFields(undefined)).toEqual({});
		expect(parseExtraFields('')).toEqual({});
	});
});
