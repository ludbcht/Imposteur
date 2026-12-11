import { relations } from 'drizzle-orm';
import { integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rooms = pgTable('rooms', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  hostUserId: integer('host_user_id').references(() => users.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('LOBBY'),
  settings: jsonb('settings').notNull(),
  roundNumber: integer('round_number').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const playerStats = pgTable(
  'player_stats',
  {
    id: serial('id').primaryKey(),
    roomCode: text('room_code').notNull(),
    playerName: text('player_name').notNull(),
    score: integer('score').notNull().default(0),
    gamesPlayed: integer('games_played').notNull().default(0),
    wins: integer('wins').notNull().default(0),
    timesImpostor: integer('times_impostor').notNull().default(0),
    impostorWins: integer('impostor_wins').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('player_stats_room_player_idx').on(table.roomCode, table.playerName)],
);

export const customWords = pgTable('custom_words', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  roomCode: text('room_code'),
  word: text('word').notNull(),
  closeWord: text('close_word'),
  category: text('category').notNull(),
  difficulty: text('difficulty').notNull().default('intermediaire'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usedWords = pgTable('used_words', {
  id: serial('id').primaryKey(),
  roomCode: text('room_code').notNull(),
  word: text('word').notNull(),
  category: text('category').notNull(),
  roundNumber: integer('round_number').notNull(),
  usedAt: timestamp('used_at').defaultNow().notNull(),
});

export const matchHistory = pgTable('match_history', {
  id: serial('id').primaryKey(),
  roomCode: text('room_code').notNull(),
  hostUserId: integer('host_user_id').references(() => users.id, { onDelete: 'set null' }),
  roundNumber: integer('round_number').notNull(),
  secretWord: text('secret_word').notNull(),
  category: text('category').notNull(),
  winnerSide: text('winner_side').notNull(),
  impostorNames: jsonb('impostor_names').notNull(),
  eliminatedName: text('eliminated_name'),
  impostorGuessedWord: text('impostor_guessed_word'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  rooms: many(rooms),
  customWords: many(customWords),
  matchHistory: many(matchHistory),
}));

export const roomsRelations = relations(rooms, ({ one }) => ({
  host: one(users, {
    fields: [rooms.hostUserId],
    references: [users.id],
  }),
}));

export const customWordsRelations = relations(customWords, ({ one }) => ({
  owner: one(users, {
    fields: [customWords.userId],
    references: [users.id],
  }),
}));

export const matchHistoryRelations = relations(matchHistory, ({ one }) => ({
  host: one(users, {
    fields: [matchHistory.hostUserId],
    references: [users.id],
  }),
}));
