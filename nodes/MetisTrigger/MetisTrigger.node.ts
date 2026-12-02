import {
	NodeConnectionTypes,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
} from 'n8n-workflow';
import { verifySignature } from './verify';

export class MetisTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Metis Trigger',
		name: 'metisTrigger',
		icon: { light: 'file:../../icons/metis.svg', dark: 'file:../../icons/metis.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow when pages or database rows change in Metis',
		defaults: { name: 'Metis Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'metisApi', required: true }],
		webhooks: [{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' }],
		triggerPanel: {
			header: 'Paste this node\'s webhook URL into Metis',
			executionsHelp: {
				inactive:
					'Copy the <b>Test URL</b> above. In Metis, open <b>Settings → Integrations</b>, choose <b>Edit</b> on the integration, paste it under <b>Webhook address</b> and save. Then click <b>Listen for test event</b> and choose <b>Send test event</b> in Metis (tick Test event under Events to see it here).<br><br>When the workflow works, paste the <b>Production URL</b> into Metis instead and publish the workflow.',
				active:
					'The workflow runs when Metis sends an event to the <b>Production URL</b>. Make sure it is the Webhook address of the integration in Metis: <b>Settings → Integrations → Edit</b>.',
			},
			activationHint:
				'Paste the Production URL under Webhook address in the integration\'s Edit dialog in Metis, then publish this workflow.',
		},
		properties: [
			{
				displayName:
					'Metis can\'t set its webhook address from n8n. Copy this node\'s webhook URL (above) and paste it under <b>Webhook address</b> in the integration\'s <b>Edit</b> dialog in Metis (Settings → Integrations). Put the <b>Signing Secret</b> shown there in the Metis API credential.',
				name: 'notice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: [
					{ name: 'Page Created', value: 'page.created' },
					{ name: 'Page Deleted', value: 'page.deleted' },
					{ name: 'Page Updated', value: 'page.updated' },
					{ name: 'Row Created', value: 'row.created' },
					{ name: 'Row Deleted', value: 'row.deleted' },
					{ name: 'Row Updated', value: 'row.updated' },
					{ name: 'Test Event', value: 'test', description: 'Sent by Send test event in Metis' },
				],
				default: ['page.created', 'page.updated', 'page.deleted', 'row.created', 'row.updated', 'row.deleted'],
				description: 'Which changes start the workflow. Metis sends every event; the others are ignored.',
			},
		],
	};

	// Metis has no API for setting an integration's webhook address: the person pastes this node's
	// URL into the integration's Edit dialog. So there is nothing to register or remove here.
	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				return true;
			},
			async create(this: IHookFunctions): Promise<boolean> {
				return true;
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		const credentials = await this.getCredentials('metisApi');
		const secret = String(credentials.webhookSecret ?? '');
		const rawBody = (req as unknown as { rawBody?: Buffer }).rawBody ?? JSON.stringify(req.body ?? {});
		const ok = verifySignature(
			secret,
			this.getHeaderData()['x-metis-timestamp'] as string | undefined,
			this.getHeaderData()['x-metis-signature'] as string | undefined,
			rawBody,
		);
		if (!ok) {
			const res = this.getResponseObject();
			res
				.status(401)
				.json({ error: secret ? 'Signature does not match the signing secret' : 'Add the signing secret to the Metis API credential' });
			return { noWebhookResponse: true };
		}
		const event = this.getBodyData() as IDataObject;
		const events = this.getNodeParameter('events', []) as string[];
		if (!events.includes(String(event.type))) return { webhookResponse: { ok: true, ignored: event.type } };
		return { workflowData: [this.helpers.returnJsonArray(event)] };
	}
}
