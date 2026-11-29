/* eslint-disable @n8n/community-nodes/credential-test-required -- there is nothing to test
   over HTTP: the credential is exercised by driving a browser through the Playwright
   Automation node, and a failed login is reported by that node. */
import type { ICredentialType, INodeProperties } from 'n8n-workflow';

/**
 * Credentials a workflow may hand to Script -> Run.
 *
 * One credential per site (e.g. an internet-banking login for each bank), attached to the
 * node in the editor. n8n encrypts it with the instance encryption key and decrypts it in
 * memory for the execution, so the values never enter the workflow JSON, the execution data
 * or a file on disk. The script receives them as `credentials` - see README, "Credentials".
 */
export class PlaywrightSiteLoginApi implements ICredentialType {
	name = 'playwrightSiteLoginApi';

	displayName = 'Playwright Site Login API';

	icon = 'file:playwright-automation.svg' as const;

	documentationUrl = 'https://github.com/choozm/n8n-nodes-playwright-automation#-credentials';

	// Which node can use this credential, for n8n's credential UI.
	supportedNodes = ['playwrightAutomation'];

	properties: INodeProperties[] = [
		{
			displayName: 'User ID',
			name: 'username',
			type: 'string',
			default: '',
			required: true,
		},
		{
			displayName: 'Password',
			name: 'password',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
		},
		{
			displayName: 'Extra Fields',
			name: 'extraFields',
			type: 'string',
			typeOptions: {
				rows: 4,
			},
			default: '',
			description:
				'Optional name=value pairs, one per line (# starts a comment). Exposed to Script -> Run as credentials.fields, so a site needing more than a user id and password needs no code change.',
		},
	];
}
