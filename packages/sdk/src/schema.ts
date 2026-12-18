/**
 * Canonical KikisApp manifest JSON Schema (draft-07).
 *
 * Single source of truth for the manifest contract. Provider apps must import
 * this via the `@kikis-app/kikis-app/schema` subpath export rather than keeping
 * their own copy, so a field addition only has to be made in one place.
 *
 * JSON Schema formats (such as `date-time`, used by the manifest schema) must be
 * registered via `ajv-formats`; otherwise Ajv's strict format handling fails at
 * compile time.
 *
 * @example
 * ```ts
 * import Ajv from 'ajv'
 * import addFormats from 'ajv-formats'
 * import schema from '@kikis-app/kikis-app/schema'
 *
 * const ajv = new Ajv()
 * addFormats(ajv)
 * const validate = ajv.compile(schema)
 * ```
 */
import kikisAppSchema from './schemas/kikis-app.schema.json'

export const schema: Record<string, unknown> = kikisAppSchema

export default schema