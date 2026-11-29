import { NodeOperationError, type IDataObject, type IExecuteFunctions, type INodeExecutionData } from 'n8n-workflow';

import { parseExtraFields, runScript, type ISiteCredentialValues } from '../actions/script';
import { PlaywrightManager } from '../PlaywrightManager';
import { ScriptOperation, type ActionResult } from '../types';

import { type IController } from './IController';

/**
 * Resolve the optional `playwrightSiteLoginApi` credential. A node without one keeps working:
 * `getCredentials` throws when nothing is attached, and the script then sees `undefined`.
 */
async function resolveSiteCredentials(
    executeFunctions: IExecuteFunctions,
): Promise<ISiteCredentialValues | undefined> {
    let raw: IDataObject;
    try {
        raw = await executeFunctions.getCredentials<IDataObject>('playwrightSiteLoginApi');
    } catch {
        return undefined;
    }

    const username = typeof raw.username === 'string' ? raw.username : '';
    const password = typeof raw.password === 'string' ? raw.password : '';

    return {
        username,
        password,
        fields: { username, password, ...parseExtraFields(raw.extraFields) },
    };
}

export class ScriptController implements IController {
    async execute(executeFunctions: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData> {
        const operation = executeFunctions.getNodeParameter('operation', itemIndex) as ScriptOperation;
        const manager = PlaywrightManager.getInstance();

        const sessionId = executeFunctions.getNodeParameter('sessionId', itemIndex) as string;
        const session = manager.getSession(sessionId);

        if (!session) {
            throw new NodeOperationError(executeFunctions.getNode(), `Session ${sessionId} not found`, { itemIndex });
        }

        const page = session.page;
        const context = session.context;

        let result: ActionResult | undefined;

        switch (operation) {
            case ScriptOperation.Run: {
                const scriptCode = executeFunctions.getNodeParameter('scriptCode', itemIndex) as string;
                const credentials = await resolveSiteCredentials(executeFunctions);
                result = await runScript(page, context, scriptCode, credentials);
                break;
            }
            default:
                throw new NodeOperationError(executeFunctions.getNode(), `Operation ${operation} not supported for Script resource`, { itemIndex });
        }

        return {
            json: result as unknown as IDataObject,
            pairedItem: itemIndex,
        };
    }
}
