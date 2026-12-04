import { Router } from 'express';
import { requireAuth, UNAUTHENTICATED_RESPONSE } from '../middleware/requireAuth.js';
import { loadBoard, replaceBoard } from '../services/boardService.js';

const SERVER_ERROR_RESPONSE = { code: 'server-error', message: 'Something went wrong' };

// The signed-in user's board. The user always comes from the session, never from the request.
export function boardRoutes(): Router {
  const router = Router();

  router.get('/api/board', requireAuth, async (req, res) => {
    try {
      const result = await loadBoard(req.session.userId!);
      if (result.kind === 'no-user') {
        res.status(401).json(UNAUTHENTICATED_RESPONSE);
      } else if (result.kind === 'no-board') {
        res.status(404).json({ code: 'no-board', message: 'No board yet' });
      } else {
        res.status(200).json({ columns: result.columns, version: result.version });
      }
    } catch (error) {
      console.error('Loading the board failed', error);
      res.status(500).json(SERVER_ERROR_RESPONSE);
    }
  });

  router.put('/api/board', requireAuth, async (req, res) => {
    try {
      const result = await replaceBoard(
        req.session.userId!,
        req.body?.columns,
        req.body?.baseVersion,
      );
      if (result.kind === 'no-user') {
        res.status(401).json(UNAUTHENTICATED_RESPONSE);
      } else if (result.kind === 'invalid') {
        res.status(400).json({ code: 'invalid-board', message: 'The board is not valid' });
      } else if (result.kind === 'conflict') {
        // The caller's copy is out of date. It gets the current board, to show or to build on.
        res.status(409).json({
          code: 'board-changed',
          message: 'The board was changed somewhere else',
          columns: result.current?.columns ?? null,
          version: result.current?.version ?? 0,
        });
      } else {
        res.status(200).json({ columns: result.columns, version: result.version });
      }
    } catch (error) {
      console.error('Saving the board failed', error);
      res.status(500).json(SERVER_ERROR_RESPONSE);
    }
  });

  return router;
}
