import { Router, Request, Response } from 'express';
// import { getDbClient } from './db';
import { simulateHeavyEncryption } from './utils/crypto';
import { Worker } from 'worker_threads';
import path from 'path';

const router = Router();

// --- INVENTORY MANAGEMENT ---

// GET /hospital-status
// Returns the current inventory count.
router.get('/hospital-status', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT count FROM inventory WHERE item_name = $1',
            ['Pfizer-Batch-A']
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Inventory not found' });
        }

        res.json({ count: result.rows[0].count });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});


// POST /reserve-dose
// Accepts a patientId. Checks if stock > 0. Decrements stock. Inserts a reservation.
router.post('/reserve-dose', async (req: Request, res: Response) => {
    const { patientId } = req.body;

    const client = await pool.connect(); // FROM POOL

    try {
        await client.query('BEGIN'); // 🚀 Start transaction

        // 1. Lock inventory row for update
        const stockRes = await client.query(
            `SELECT count 
             FROM inventory 
             WHERE item_name = $1 
             FOR UPDATE`,
            ['Pfizer-Batch-A']
        );

        if (stockRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Inventory not found' });
        }

        const currentStock = stockRes.rows[0].count;

        // 2. Check stock
        if (currentStock <= 0) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'No doses available' });
        }

        // 3. Decrement stock
        await client.query(
            `UPDATE inventory 
             SET count = count - 1 
             WHERE item_name = $1`,
            ['Pfizer-Batch-A']
        );

        // 4. Create reservation
        await client.query(
            `INSERT INTO reservations (patient_id, status, timestamp) 
             VALUES ($1, $2, NOW())`,
            [patientId, 'CONFIRMED']
        );

        await client.query('COMMIT'); // 🚀 Everything successful

        res.json({ success: true, message: 'Dose reserved' });

    } catch (err) {
        await client.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        client.release(); // Return connection to pool
    }
});


// --- VITALS INGESTION ---

// POST /ingest-vitals
// Accepts raw vitals. Performs heavy encryption. Returns success.
// encryptionWorker.js


router.post('/ingest-vitals', async (req: Request, res: Response) => {
    const { vitals } = req.body;

    const worker = new Worker(path.join(__dirname, 'encryptionWorker.js'));

    worker.postMessage({ vitals });

    worker.on('message', (message) => {
        if (message.done) {
            res.json({
                success: true,
                message: 'Vitals processed (in background thread)',
            });
        }
    });

    worker.on('error', err => {
        console.error('Worker error:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    });

    worker.on('exit', code => {
        if (code !== 0)
            console.error(`Worker stopped with exit code ${code}`);
    });
});



export default router;
