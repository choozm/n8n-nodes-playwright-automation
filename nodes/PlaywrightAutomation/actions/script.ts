import type { BrowserContext, Page } from 'playwright';

import type { ScriptResult } from '../types';

/** Values resolved from the node's `playwrightSiteLoginApi` credential. */
export interface ISiteCredentialValues {
    username: string;
    password: string;
    /** username, password and any extra `name=value` pairs, by key. */
    fields: Record<string, string>;
}

/**
 * Parse the credential's optional "Extra Fields" block: one `name=value` per line, with
 * `#` comments and blank lines ignored. Keeping this in the credential means a site that
 * needs a third value (a TOTP seed, a security answer) needs no code change.
 */
export function parseExtraFields(raw: unknown): Record<string, string> {
    const fields: Record<string, string> = {};
    if (typeof raw !== 'string' || raw.trim() === '') {
        return fields;
    }

    for (const line of raw.split(/\r?\n/)) {
        const text = line.trim();
        if (text === '' || text.startsWith('#')) {
            continue;
        }
        const separator = text.indexOf('=');
        if (separator <= 0) {
            continue;
        }
        const key = text.slice(0, separator).trim();
        if (key === '') {
            continue;
        }
        // eslint-disable-next-line security/detect-object-injection -- key is operator input from the credential, never request data
        fields[key] = text.slice(separator + 1).trim();
    }

    return fields;
}

export async function runScript(
    page: Page,
    context: BrowserContext,
    scriptCode: string,
    credentials?: ISiteCredentialValues,
): Promise<ScriptResult> {
    const startTime = Date.now();

    // Create async function from code that receives page, context and credentials
    const asyncFn = new Function('page', 'context', 'credentials',
        `return (async () => { ${scriptCode} })();`
    ) as (
        page: Page,
        context: BrowserContext,
        credentials?: ISiteCredentialValues,
    ) => Promise<unknown>;

    const returnValue = await asyncFn(page, context, credentials);

    return {
        success: true,
        action: 'runScript',
        returnValue,
        executionTimeMs: Date.now() - startTime,
    };
}
