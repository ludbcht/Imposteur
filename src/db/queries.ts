import { desc, eq, and } from 'drizzle-orm';
import { db } from './index.ts';
import { customWords, matchHistory, playerStats, rooms, usedWords, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string | null) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, displayName: displayName ?? null })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName: displayName ?? null },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Erreur lors de la synchronisation du compte.', { cause: error });
  }
}

export async function upsertRoomRecord(params: {
  code: string;
  hostUserId?: number | null;
  status: string;
  settings: unknown;
  roundNumber: number;
}) {
  try {
    const result = await db
      .insert(rooms)
      .values({
        code: params.code,
        hostUserId: params.hostUserId ?? null,
        status: params.status,
        settings: params.settings,
        roundNumber: params.roundNumber,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: rooms.code,
        set: {
          status: params.status,
          settings: params.settings,
          roundNumber: params.roundNumber,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database room upsert failed:', error);
    throw new Error('Erreur lors de la sauvegarde du salon.', { cause: error });
  }
}

export async function upsertPlayerStat(params: {
  roomCode: string;
  playerName: string;
  scoreDelta: number;
  playedDelta: number;
  winDelta: number;
  impostorDelta: number;
  impostorWinDelta: number;
}) {
  try {
    const existing = await db
      .select()
      .from(playerStats)
      .where(and(eq(playerStats.roomCode, params.roomCode), eq(playerStats.playerName, params.playerName)))
      .limit(1);

    if (existing.length > 0) {
      const row = existing[0];
      const updated = await db
        .update(playerStats)
        .set({
          score: row.score + params.scoreDelta,
          gamesPlayed: row.gamesPlayed + params.playedDelta,
          wins: row.wins + params.winDelta,
          timesImpostor: row.timesImpostor + params.impostorDelta,
          impostorWins: row.impostorWins + params.impostorWinDelta,
          updatedAt: new Date(),
        })
        .where(eq(playerStats.id, row.id))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(playerStats)
      .values({
        roomCode: params.roomCode,
        playerName: params.playerName,
        score: params.scoreDelta,
        gamesPlayed: params.playedDelta,
        wins: params.winDelta,
        timesImpostor: params.impostorDelta,
        impostorWins: params.impostorWinDelta,
        updatedAt: new Date(),
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database playerStat upsert failed:', error);
    throw new Error('Erreur lors de la mise à jour des statistiques.', { cause: error });
  }
}

export async function recordUsedWord(roomCode: string, word: string, category: string, roundNumber: number) {
  try {
    const result = await db
      .insert(usedWords)
      .values({ roomCode, word, category, roundNumber })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database recordUsedWord failed:', error);
    throw new Error("Erreur lors de l'enregistrement du mot utilisé.", { cause: error });
  }
}

export async function getUsedWordsForRoom(roomCode: string) {
  try {
    return await db
      .select()
      .from(usedWords)
      .where(eq(usedWords.roomCode, roomCode))
      .orderBy(desc(usedWords.usedAt))
      .limit(100);
  } catch (error) {
    console.error('Database getUsedWordsForRoom failed:', error);
    throw new Error("Erreur lors de la récupération de l'historique des mots.", { cause: error });
  }
}

export async function recordMatchResult(params: {
  roomCode: string;
  hostUserId?: number | null;
  roundNumber: number;
  secretWord: string;
  category: string;
  winnerSide: string;
  impostorNames: string[];
  eliminatedName?: string | null;
  impostorGuessedWord?: string | null;
}) {
  try {
    const result = await db
      .insert(matchHistory)
      .values({
        roomCode: params.roomCode,
        hostUserId: params.hostUserId ?? null,
        roundNumber: params.roundNumber,
        secretWord: params.secretWord,
        category: params.category,
        winnerSide: params.winnerSide,
        impostorNames: params.impostorNames,
        eliminatedName: params.eliminatedName ?? null,
        impostorGuessedWord: params.impostorGuessedWord ?? null,
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database recordMatchResult failed:', error);
    throw new Error("Erreur lors de l'enregistrement de la manche.", { cause: error });
  }
}

export async function addCustomWordRecord(params: {
  userId?: number | null;
  roomCode?: string | null;
  word: string;
  closeWord?: string | null;
  category: string;
  difficulty: string;
}) {
  try {
    const result = await db
      .insert(customWords)
      .values({
        userId: params.userId ?? null,
        roomCode: params.roomCode ?? null,
        word: params.word,
        closeWord: params.closeWord ?? null,
        category: params.category,
        difficulty: params.difficulty,
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database addCustomWordRecord failed:', error);
    throw new Error("Erreur lors de l'ajout du mot personnalisé.", { cause: error });
  }
}

export async function getCustomWordsForUser(uid: string) {
  try {
    return await db
      .select({
        id: customWords.id,
        word: customWords.word,
        closeWord: customWords.closeWord,
        category: customWords.category,
        difficulty: customWords.difficulty,
        createdAt: customWords.createdAt,
      })
      .from(customWords)
      .innerJoin(users, eq(customWords.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(customWords.createdAt));
  } catch (error) {
    console.error('Database getCustomWordsForUser failed:', error);
    throw new Error('Erreur lors de la récupération des mots personnalisés.', { cause: error });
  }
}

export async function deleteCustomWordForUser(uid: string, wordId: number) {
  try {
    const userRows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return false;
    const deleted = await db
      .delete(customWords)
      .where(and(eq(customWords.id, wordId), eq(customWords.userId, userRows[0].id)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Database deleteCustomWordForUser failed:', error);
    throw new Error('Erreur lors de la suppression du mot personnalisé.', { cause: error });
  }
}

export async function getMatchHistoryForUser(uid: string) {
  try {
    return await db
      .select({
        id: matchHistory.id,
        roomCode: matchHistory.roomCode,
        roundNumber: matchHistory.roundNumber,
        secretWord: matchHistory.secretWord,
        category: matchHistory.category,
        winnerSide: matchHistory.winnerSide,
        impostorNames: matchHistory.impostorNames,
        eliminatedName: matchHistory.eliminatedName,
        impostorGuessedWord: matchHistory.impostorGuessedWord,
        createdAt: matchHistory.createdAt,
      })
      .from(matchHistory)
      .innerJoin(users, eq(matchHistory.hostUserId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(matchHistory.createdAt))
      .limit(30);
  } catch (error) {
    console.error('Database getMatchHistoryForUser failed:', error);
    throw new Error("Erreur lors de la récupération de l'historique.", { cause: error });
  }
}
