import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodePropertyOptions,
} from 'n8n-workflow';

type Context = IExecuteFunctions | ILoadOptionsFunctions | IHookFunctions;

/** One call to the Metis integrations API (/api/v1…) with the key from the Metis API credential. */
export async function metisRequest(
	this: Context,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs?: IDataObject,
): Promise<IDataObject> {
	const credentials = await this.getCredentials('metisApi');
	const base = String(credentials.baseUrl || 'https://app.metisnote.com').replace(/\/+$/, '');
	return (await this.helpers.httpRequestWithAuthentication.call(this, 'metisApi', {
		method,
		url: `${base}/api/v1${path}`,
		body,
		qs,
		json: true,
	})) as IDataObject;
}

/** A resource locator's value; workflows saved before the locator hold a plain string. */
export function idOf(value: unknown): string {
	return String((value && typeof value === 'object' ? (value as IDataObject).value : value) ?? '');
}

/** Pages matching the typed filter (search with no words lists them, newest first, up to 100). */
export async function searchPages(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
	const { results } = await metisRequest.call(this, 'GET', '/search', undefined, filter ? { query: filter } : undefined);
	return {
		results: ((results as IDataObject[]) ?? []).map((page) => ({
			name: `${page.icon ? `${page.icon} ` : ''}${page.title}`,
			value: page.id as string,
		})),
	};
}

export async function searchDatabases(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
	const { databases } = await metisRequest.call(this, 'GET', '/databases');
	const wanted = (filter ?? '').toLowerCase();
	return {
		results: ((databases as IDataObject[]) ?? [])
			.map((database) => ({
				name: `${database.title || 'Untitled'} (${(database.page as IDataObject)?.title ?? ''})`,
				value: database.id as string,
			}))
			.filter((d) => d.name.toLowerCase().includes(wanted)),
	};
}

/** The chosen database's properties, for the property-name dropdowns. */
export async function getProperties(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const id = idOf(this.getCurrentNodeParameter('databaseId'));
	if (!id) return [];
	const { databases } = await metisRequest.call(this, 'GET', '/databases');
	const database = ((databases as IDataObject[]) ?? []).find((d) => d.id === id);
	return ((database?.properties as IDataObject[]) ?? []).map((property) => ({
		name: property.name as string,
		value: property.name as string,
		description: property.type as string,
	}));
}

/** n8n fields are text; a filter on a checkbox needs a real true or false. */
export function filterValue(value: string): string | boolean {
	const trimmed = value.trim().toLowerCase();
	return trimmed === 'true' ? true : trimmed === 'false' ? false : value;
}
