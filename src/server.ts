import express from 'express';
import { startWorker } from './index';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.get('/health', (req, res) => {
    res.status(200).send('OK');
});

app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
    console.log('Starting worker...');
    startWorker().catch(err => {
        console.error("Worker failed to start:", err);
    });
});
