import { Knex } from 'knex';

/** The evening horse race (services/race.ts): one result per Paris day. */
export async function up(knex: Knex): Promise<void> {
  if (await knex.schema.hasTable('race_results')) return;
  await knex.schema.createTable('race_results', (t) => {
    t.date('day').primary();
    t.jsonb('ranking').notNullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('race_results');
}
