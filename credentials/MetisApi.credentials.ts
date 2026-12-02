import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class MetisApi implements ICredentialType {
	name = 'metisApi';

	displayName = 'Metis API';

	icon: Icon = { light: 'file:../icons/metis.svg', dark: 'file:../icons/metis.dark.svg' };

	documentationUrl = 'https://app.metisnote.com/guide/integrations.html';

	properties: INodeProperties[] = [
		{
			displayName: 'Integration Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Make one in Metis: Settings → Integrations → New integration. It starts with metis_.',
		},
		{
			displayName: 'Server URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://app.metisnote.com',
			description: 'Change this only if your workspace is on your own Metis server',
		},
		{
			displayName: 'Signing Secret',
			name: 'webhookSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description:
				'Only for the Metis Trigger: the secret under Webhook address in the integration\'s Edit dialog. It starts with whsec_.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}/api/v1',
			url: '/me',
			method: 'GET',
		},
	};
}
