import express, { type Request, type Response } from 'express';

export const availabilityRouter= express.Router();

availabilityRouter.get('/', (req: Request, res: Response) => {
  res.send('server is available');
});

availabilityRouter.get('/events', (req: Request, res: Response) => {
    res.send('server is available for events');
});

// mount the router on an app
