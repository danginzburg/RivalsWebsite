import { z } from 'zod'

/**
 * The veto commands the API accepts, shared by the match route and the dev demo.
 * `id` validates team, run and profile ids: uuids on a match, plain strings in the demo.
 */
export function vetoCommandSchema(id: z.ZodType<string> = z.uuid()) {
  const revision = z.number().int().nonnegative()
  const version = { runId: id, revision }
  return z.discriminatedUnion('op', [
    z.object({
      ...version,
      op: z.literal('act'),
      choice: z.union([
        z.object({ map: z.string() }),
        z.object({ side: z.enum(['Attacker', 'Defender']) }),
      ]),
    }),
    z.object({ ...version, op: z.literal('undo') }),
    z.object({ ...version, op: z.literal('reset') }),
    z.object({ revision, op: z.literal('ready'), teamId: id, ready: z.boolean() }),
    /** An admin flips the coin without waiting for both teams to ready up. */
    z.object({ revision, op: z.literal('flip') }),
    /** The coin flip winner chooses who bans first. */
    z.object({ revision, op: z.literal('first'), firstTeamId: id }),
    z.object({ revision, op: z.literal('standin'), teamId: id, profileId: id.nullable() }),
  ])
}

export type VetoCommand = z.infer<ReturnType<typeof vetoCommandSchema>>
export type VetoChoice = Extract<VetoCommand, { op: 'act' }>['choice']
/** A ready-check command as the panel builds it, before the revision is added. */
type WithoutRevision<T> = T extends unknown ? Omit<T, 'revision'> : never
export type VetoPrepCommand = WithoutRevision<Exclude<VetoCommand, { runId: string }>>
