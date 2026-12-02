import { z } from 'zod';

/** Display metadata attached to schema fields; drives the form and the extraction prompt. */
export interface FieldMeta {
  label: string;
  unit?: string;
  group?: string;
  step?: number;
  help?: string;
}

const metaStore = new WeakMap<z.ZodTypeAny, FieldMeta>();

export function withMeta<T extends z.ZodTypeAny>(schema: T, meta: FieldMeta): T {
  metaStore.set(schema, meta);
  return schema;
}

export function getMeta(schema: z.ZodTypeAny): FieldMeta | undefined {
  return metaStore.get(schema);
}

/** Number field with range and metadata. */
export function num(label: string, unit: string, min: number, max: number, opts: Omit<FieldMeta, 'label' | 'unit'> = {}) {
  return withMeta(z.number().finite().min(min).max(max), { label, unit, ...opts });
}

export function int(label: string, unit: string, min: number, max: number, opts: Omit<FieldMeta, 'label' | 'unit'> = {}) {
  return withMeta(z.number().int().min(min).max(max), { label, unit, step: 1, ...opts });
}

export function choice<const T extends readonly [string, ...string[]]>(label: string, values: T, opts: Omit<FieldMeta, 'label'> = {}) {
  return withMeta(z.enum(values), { label, ...opts });
}

export function flag(label: string, opts: Omit<FieldMeta, 'label'> = {}) {
  return withMeta(z.boolean(), { label, ...opts });
}

export function text(label: string, opts: Omit<FieldMeta, 'label'> = {}) {
  return withMeta(z.string().max(60), { label, ...opts });
}

export function list<T extends z.AnyZodObject>(label: string, item: T, min: number, max: number, opts: Omit<FieldMeta, 'label'> = {}) {
  return withMeta(z.array(item).min(min).max(max), { label, ...opts });
}

export type FieldKind =
  | { kind: 'number'; min: number; max: number; int: boolean }
  | { kind: 'enum'; options: string[] }
  | { kind: 'boolean' }
  | { kind: 'string' }
  | { kind: 'list'; item: z.AnyZodObject; min: number; max: number };

export interface FieldInfo {
  key: string;
  meta: FieldMeta;
  type: FieldKind;
  schema: z.ZodTypeAny;
}

export function describeField(key: string, schema: z.ZodTypeAny): FieldInfo {
  const meta = getMeta(schema) ?? { label: key };
  if (schema instanceof z.ZodNumber) {
    return {
      key,
      meta,
      schema,
      type: { kind: 'number', min: schema.minValue ?? -Infinity, max: schema.maxValue ?? Infinity, int: schema.isInt },
    };
  }
  if (schema instanceof z.ZodEnum) return { key, meta, schema, type: { kind: 'enum', options: [...(schema.options as string[])] } };
  if (schema instanceof z.ZodBoolean) return { key, meta, schema, type: { kind: 'boolean' } };
  if (schema instanceof z.ZodArray) {
    const def = schema._def as { minLength: { value: number } | null; maxLength: { value: number } | null };
    return {
      key,
      meta,
      schema,
      type: {
        kind: 'list',
        item: schema.element as z.AnyZodObject,
        min: def.minLength?.value ?? 0,
        max: def.maxLength?.value ?? 50,
      },
    };
  }
  return { key, meta, schema, type: { kind: 'string' } };
}

export function describeObject(schema: z.AnyZodObject): FieldInfo[] {
  return Object.entries(schema.shape as Record<string, z.ZodTypeAny>).map(([k, s]) => describeField(k, s));
}
