import { Router, Request, Response } from 'express';
import { dunce, tonight } from '../services/race.js';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    res.json(await tonight());
  } catch (e: any) {
    console.error('race:', e.message);
    res.status(500).json({ error: 'Course indisponible' });
  }
});

router.get('/dunce', async (req: Request, res: Response) => {
  try {
    res.json(await dunce());
  } catch (e: any) {
    console.error('race dunce:', e.message);
    res.json(null);
  }
});

export default router;
