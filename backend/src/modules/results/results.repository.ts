import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { Database } from '../../infra/database/database.js';

export type Breakdown = 'faculty' | 'year';

@Injectable()
export class ResultsRepository {
  constructor(@Inject(Database) private readonly db: Database) {}

  async totals(pollId: string) {
    const [ballots, options, answeredChoice, answeredText] = await Promise.all([
      this.db
        .selectFrom('ballots')
        .select((eb) => eb.fn.countAll<string>().as('n'))
        .where('pollId', '=', pollId)
        .executeTakeFirstOrThrow(),
      this.db
        .selectFrom('ballotChoices')
        .select([
          'elementId',
          'optionId',
          (eb) => eb.fn.countAll<string>().as('n'),
        ])
        .where('pollId', '=', pollId)
        .groupBy(['elementId', 'optionId'])
        .execute(),
      this.db
        .selectFrom('ballotChoices')
        .select(['elementId', sql<string>`count(DISTINCT ballot_id)`.as('n')])
        .where('pollId', '=', pollId)
        .groupBy('elementId')
        .execute(),
      this.db
        .selectFrom('ballotTextAnswers')
        .select(['elementId', (eb) => eb.fn.countAll<string>().as('n')])
        .where('pollId', '=', pollId)
        .groupBy('elementId')
        .execute(),
    ]);
    return {
      totalBallots: Number(ballots.n),
      options: options.map((r) => ({ ...r, n: Number(r.n) })),
      answered: [...answeredChoice, ...answeredText].map((r) => ({
        elementId: r.elementId,
        n: Number(r.n),
      })),
    };
  }

  /** Option counts per faculty or entry-year snapshot. Null → "unknown". */
  async byGroup(pollId: string, by: Breakdown) {
    const col = by === 'faculty' ? 'b.facultyCode' : 'b.studentYear';
    const [groupTotals, counts] = await Promise.all([
      this.db
        .selectFrom('ballots as b')
        .select([
          sql<string | null>`${sql.ref(col)}::text`.as('grp'),
          (eb) => eb.fn.countAll<string>().as('n'),
        ])
        .where('b.pollId', '=', pollId)
        .groupBy(col)
        .execute(),
      this.db
        .selectFrom('ballotChoices as c')
        .innerJoin('ballots as b', 'b.id', 'c.ballotId')
        .select([
          sql<string | null>`${sql.ref(col)}::text`.as('grp'),
          'c.elementId',
          'c.optionId',
          (eb) => eb.fn.countAll<string>().as('n'),
        ])
        .where('c.pollId', '=', pollId)
        .groupBy([col, 'c.elementId', 'c.optionId'])
        .execute(),
    ]);
    return {
      groupTotals: groupTotals.map((g) => ({
        group: g.grp ?? 'unknown',
        n: Number(g.n),
      })),
      counts: counts.map((c) => ({
        group: c.grp ?? 'unknown',
        elementId: c.elementId,
        optionId: c.optionId,
        n: Number(c.n),
      })),
    };
  }

  /**
   * Identify-sender polls: each ballot with the respondent's id and answers,
   * oldest first. `after` is the last ballot of the previous page.
   */
  async responses(
    pollId: string,
    after: { t: Date; id: string } | undefined,
    limit: number,
  ) {
    let q = this.db
      .selectFrom('ballots')
      .select(['id', 'respondentCode', 'submittedAt'])
      .where('pollId', '=', pollId)
      .orderBy('submittedAt')
      .orderBy('id')
      .limit(limit + 1);
    if (after) {
      q = q.where((eb) =>
        eb(eb.refTuple('submittedAt', 'id'), '>', eb.tuple(after.t, after.id)),
      );
    }
    const rows = await q.execute();
    const ballots = rows.slice(0, limit);
    const ids = ballots.map((b) => b.id);
    const [choices, texts] =
      ids.length === 0
        ? [[], []]
        : await Promise.all([
            this.db
              .selectFrom('ballotChoices')
              .select(['ballotId', 'elementId', 'optionId'])
              .where('ballotId', 'in', ids)
              .execute(),
            this.db
              .selectFrom('ballotTextAnswers')
              .select(['ballotId', 'elementId', 'answer'])
              .where('ballotId', 'in', ids)
              .execute(),
          ]);
    return { ballots, choices, texts, hasMore: rows.length > limit };
  }

  /**
   * Free-text answers for one question, in an order that is random but fixed
   * per question. The same person's answers sit at unrelated positions in
   * other questions, and neither the order nor the cursor says who answered
   * or when.
   */
  async textAnswers(
    pollId: string,
    elementId: string,
    after: string | undefined,
    limit: number,
  ) {
    // Ballot ids are random UUIDs, so the hash can't be traced back to one.
    const position = sql<string>`md5(ballot_id::text || element_id::text)`;
    let q = this.db
      .selectFrom('ballotTextAnswers')
      .select(['answer', position.as('position')])
      .where('pollId', '=', pollId)
      .where('elementId', '=', elementId)
      .orderBy('position')
      .limit(limit + 1);
    if (after) q = q.where(position, '>', after);
    const rows = await q.execute();
    const items = rows.slice(0, limit);
    return {
      items: items.map((r) => ({ text: r.answer })),
      nextCursor:
        rows.length > limit && items.length > 0
          ? Buffer.from(items.at(-1)!.position).toString('base64url')
          : null,
    };
  }
}
