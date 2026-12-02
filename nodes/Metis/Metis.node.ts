import {
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type ILoadOptionsFunctions,
	type INodeExecutionData,
	type INodeProperties,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';
import { filterValue, getProperties, idOf, metisRequest, searchDatabases, searchPages } from './GenericFunctions';

const show = (resource: string, operation: string[]) => ({ show: { resource: [resource], operation } });

// A locator, not a dropdown: an ID from an expression (a row just made, a page past the first 100) is not flagged as unsupported.
const locator = (searchListMethod: string, placeholder: string): Pick<INodeProperties, 'type' | 'default' | 'modes'> => ({
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	modes: [
		{ displayName: 'From List', name: 'list', type: 'list', typeOptions: { searchListMethod, searchable: true } },
		{ displayName: 'By ID', name: 'id', type: 'string', placeholder },
	],
});

const databaseField = (operation: string[]): INodeProperties => ({
	displayName: 'Database',
	name: 'databaseId',
	...locator('searchDatabases', 'Database ID'),
	required: true,
	description: 'A database on a page connected to this integration',
	displayOptions: show('row', operation),
});

const propertiesField = (operation: string[], description: string): INodeProperties => ({
	displayName: 'Properties',
	name: 'properties',
	type: 'fixedCollection',
	typeOptions: { multipleValues: true },
	placeholder: 'Add Property',
	default: {},
	description,
	displayOptions: show('row', operation),
	options: [
		{
			displayName: 'Property',
			name: 'property',
			values: [
				{
					displayName: 'Name or ID',
					name: 'name',
					type: 'options',
					typeOptions: { loadOptionsMethod: 'getProperties', loadOptionsDependsOn: ['databaseId.value'] },
					default: '',
					description: 'Choose from the list, or specify a property name using an <a href="https://docs.n8n.io/code/expressions/">expression</a>. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
				},
				{
					displayName: 'Value',
					name: 'value',
					type: 'string',
					default: '',
					description:
						'Checkboxes take true or false, dates YYYY-MM-DD, multi-selects and relations a comma-separated list',
				},
			],
		},
	],
});

const returnAllFields = (operation: string[]): INodeProperties[] => [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: show('row', operation),
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { resource: ['row'], operation, returnAll: [false] } },
	},
];

export class Metis implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Metis',
		name: 'metis',
		icon: { light: 'file:../../icons/metis.svg', dark: 'file:../../icons/metis.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Read and write Metis pages and database rows',
		defaults: { name: 'Metis' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'metisApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Database', value: 'database' },
					{ name: 'Page', value: 'page' },
					{ name: 'Row', value: 'row' },
				],
				default: 'page',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['database'] } },
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						action: 'Get many databases',
						description: 'List the databases the integration reaches, with their properties',
					},
				],
				default: 'getAll',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['page'] } },
				options: [
					{ name: 'Append', value: 'append', action: 'Append to a page', description: 'Add Markdown to the end of a page' },
					{ name: 'Create', value: 'create', action: 'Create a page', description: 'Add a page under a connected page' },
					{ name: 'Get', value: 'get', action: 'Get a page', description: 'Get a page as Markdown, with its subpages' },
					{ name: 'Search', value: 'search', action: 'Search pages', description: 'Find pages whose text matches' },
				],
				default: 'search',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['row'] } },
				options: [
					{ name: 'Create', value: 'create', action: 'Create a row', description: 'Add a row to a database' },
					{ name: 'Delete', value: 'delete', action: 'Delete a row', description: 'Delete a row from a database' },
					{ name: 'Get Many', value: 'getAll', action: 'Get many rows', description: 'Get every row of a database' },
					{ name: 'Query', value: 'query', action: 'Query rows', description: 'Get the rows that match a filter' },
					{ name: 'Update', value: 'update', action: 'Update a row', description: 'Change the properties of a row' },
				],
				default: 'getAll',
			},

			// ---- Page ----
			{
				displayName: 'Search Text',
				name: 'query',
				type: 'string',
				default: '',
				description: 'Words to find in page titles and text. Leave empty to list every page it reaches.',
				displayOptions: show('page', ['search']),
			},
			{
				displayName: 'Page',
				name: 'pageId',
				...locator('searchPages', 'Page ID'),
				required: true,
				description: 'A page, or a database row (rows are pages too)',
				displayOptions: show('page', ['get', 'append']),
			},
			{
				displayName: 'Parent Page',
				name: 'parentId',
				...locator('searchPages', 'Page ID'),
				required: true,
				description: 'The new page goes under this one',
				displayOptions: show('page', ['create']),
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				default: '',
				displayOptions: show('page', ['create']),
			},
			{
				displayName: 'Content (Markdown)',
				name: 'markdown',
				type: 'string',
				typeOptions: { rows: 5 },
				default: '',
				required: true,
				displayOptions: show('page', ['append']),
			},
			{
				displayName: 'Content (Markdown)',
				name: 'markdown',
				type: 'string',
				typeOptions: { rows: 5 },
				default: '',
				displayOptions: show('page', ['create']),
			},
			{
				displayName: 'Icon',
				name: 'icon',
				type: 'string',
				default: '',
				placeholder: '📝',
				description: 'An emoji for the page',
				displayOptions: show('page', ['create']),
			},

			// ---- Row ----
			databaseField(['create', 'delete', 'getAll', 'query', 'update']),
			{
				displayName: 'Row ID',
				name: 'rowId',
				type: 'string',
				required: true,
				default: '',
				description: 'The ID of the row, as Get Many, Query or the trigger give it',
				displayOptions: show('row', ['update', 'delete']),
			},
			propertiesField(['create'], 'Values for the new row, by property name'),
			propertiesField(['update'], 'The properties to change; the rest stay as they are'),
			...returnAllFields(['getAll', 'query']),
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				placeholder: 'Add Condition',
				default: {},
				description: 'Every condition must hold',
				displayOptions: show('row', ['query']),
				options: [
					{
						displayName: 'Condition',
						name: 'condition',
						values: [
							{
								displayName: 'Property Name or ID',
								name: 'property',
								type: 'options',
								typeOptions: { loadOptionsMethod: 'getProperties', loadOptionsDependsOn: ['databaseId.value'] },
								default: '',
								description: 'Choose from the list, or specify a property name using an <a href="https://docs.n8n.io/code/expressions/">expression</a>. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
							},
							{
								displayName: 'Operator',
								name: 'operator',
								type: 'options',
								options: [
									{ name: 'Contains', value: 'contains' },
									{ name: 'Does Not Contain', value: 'notContains' },
									{ name: 'Equals', value: 'equals' },
									{ name: 'Greater Than', value: 'greaterThan' },
									{ name: 'Is Empty', value: 'isEmpty' },
									{ name: 'Is Not Empty', value: 'isNotEmpty' },
									{ name: 'Less Than', value: 'lessThan' },
									{ name: 'Not Equals', value: 'notEquals' },
								],
								default: 'equals',
							},
							{
								displayName: 'Value',
								name: 'value',
								type: 'string',
								default: '',
								description: 'Checkboxes take true or false; dates compare as YYYY-MM-DD',
								displayOptions: { hide: { operator: ['isEmpty', 'isNotEmpty'] } },
							},
						],
					},
				],
			},
			{
				displayName: 'Sort',
				name: 'sort',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				placeholder: 'Add Sort',
				default: {},
				displayOptions: show('row', ['query']),
				options: [
					{
						displayName: 'Order',
						name: 'order',
						values: [
							{
								displayName: 'Sort By Name or ID',
								name: 'property',
								type: 'options',
								typeOptions: { loadOptionsMethod: 'getSortFields', loadOptionsDependsOn: ['databaseId.value'] },
								default: '',
								description: 'A property, or when the row was made or last changed. Choose from the list, or specify a property name using an <a href="https://docs.n8n.io/code/expressions/">expression</a>. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
							},
							{
								displayName: 'Direction',
								name: 'direction',
								type: 'options',
								options: [
									{ name: 'Ascending', value: 'asc' },
									{ name: 'Descending', value: 'desc' },
								],
								default: 'asc',
							},
						],
					},
				],
			},
			{
				displayName: 'Updated After',
				name: 'updatedAfter',
				type: 'dateTime',
				default: '',
				description: 'Only rows changed after this time',
				displayOptions: show('row', ['query']),
			},
		],
	};

	methods = {
		listSearch: { searchPages, searchDatabases },
		loadOptions: {
			getProperties,
			async getSortFields(this: ILoadOptionsFunctions) {
				return [
					{ name: 'Created Time', value: '@createdAt' },
					{ name: 'Last Edited Time', value: '@updatedAt' },
					...(await getProperties.call(this)),
				];
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];
		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;
		const push = (data: IDataObject | IDataObject[], item: number) =>
			out.push(...this.helpers.constructExecutionMetaData(this.helpers.returnJsonArray(data), { itemData: { item } }));

		for (let i = 0; i < items.length; i++) {
			try {
				if (resource === 'database') {
					const { databases } = await metisRequest.call(this, 'GET', '/databases');
					push(databases as IDataObject[], i);
				} else if (resource === 'page') {
					push(await page.call(this, operation, i), i);
				} else {
					push(await row.call(this, operation, i), i);
				}
			} catch (error) {
				if (this.continueOnFail()) {
					push({ error: (error as Error).message }, i);
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}
		return [out];
	}
}

async function page(this: IExecuteFunctions, operation: string, i: number): Promise<IDataObject | IDataObject[]> {
	const param = (name: string) => this.getNodeParameter(name, i) as string;
	const id = (name: 'pageId' | 'parentId') => idOf(this.getNodeParameter(name, i));
	if (operation === 'search') {
		const { results } = await metisRequest.call(this, 'GET', '/search', undefined, { query: param('query') });
		return results as IDataObject[];
	}
	if (operation === 'get') return metisRequest.call(this, 'GET', `/pages/${encodeURIComponent(id('pageId'))}`);
	if (operation === 'create')
		return metisRequest.call(this, 'POST', '/pages', {
			parentId: id('parentId'),
			title: param('title'),
			markdown: param('markdown'),
			icon: param('icon'),
		});
	return metisRequest.call(this, 'POST', `/pages/${encodeURIComponent(id('pageId'))}/append`, { markdown: param('markdown') });
}

async function row(this: IExecuteFunctions, operation: string, i: number): Promise<IDataObject | IDataObject[]> {
	const database = encodeURIComponent(idOf(this.getNodeParameter('databaseId', i)));
	const properties = () =>
		Object.fromEntries(
			((this.getNodeParameter('properties.property', i, []) as Array<{ name: string; value: string }>) ?? [])
				.filter((p) => p.name)
				.map((p) => [p.name, p.value]),
		);

	if (operation === 'create') {
		const answer = await metisRequest.call(this, 'POST', `/databases/${database}/rows`, { rows: [properties()] });
		const unmatched = answer.unmatched as string[];
		return { id: (answer.rowIds as string[])[0], ...(unmatched?.length ? { unmatched } : {}) };
	}
	if (operation === 'update') {
		const id = this.getNodeParameter('rowId', i) as string;
		return { id, ...(await metisRequest.call(this, 'PATCH', `/databases/${database}/rows`, { rows: [{ id, properties: properties() }] })) };
	}
	if (operation === 'delete') {
		const id = this.getNodeParameter('rowId', i) as string;
		return { id, ...(await metisRequest.call(this, 'POST', `/databases/${database}/rows/delete`, { ids: [id] })) };
	}

	// getAll and query: a page at a time until the limit, or every page with Return All.
	const returnAll = this.getNodeParameter('returnAll', i) as boolean;
	const wanted = returnAll ? Infinity : (this.getNodeParameter('limit', i) as number);
	const body: IDataObject = {};
	if (operation === 'query') {
		const conditions = (this.getNodeParameter('filters.condition', i, []) as IDataObject[]) ?? [];
		body.filter = conditions.map((c) => ({
			property: c.property,
			[c.operator as string]: c.operator === 'isEmpty' || c.operator === 'isNotEmpty' ? true : filterValue(String(c.value ?? '')),
		}));
		const orders = (this.getNodeParameter('sort.order', i, []) as IDataObject[]) ?? [];
		body.sort = orders.map((o) => {
			const by = String(o.property);
			return by.startsWith('@') ? { timestamp: by.slice(1), direction: o.direction } : { property: by, direction: o.direction };
		});
		const after = this.getNodeParameter('updatedAfter', i) as string;
		if (after) body.updatedAfter = new Date(after).getTime();
	}
	const rows: IDataObject[] = [];
	let cursor: string | null = null;
	do {
		const limit = Math.min(500, wanted - rows.length);
		const answer: IDataObject =
			operation === 'query'
				? await metisRequest.call(this, 'POST', `/databases/${database}/query`, { ...body, limit, ...(cursor ? { cursor } : {}) })
				: await metisRequest.call(this, 'GET', `/databases/${database}/rows`, undefined, { limit, ...(cursor ? { cursor } : {}) });
		rows.push(...(answer.rows as IDataObject[]));
		cursor = answer.nextCursor as string | null;
	} while (cursor && rows.length < wanted);
	return rows;
}
