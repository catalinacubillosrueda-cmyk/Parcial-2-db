const express = require('express');
const path = require('path');
const { body, validationResult } = require('express-validator');
require('dotenv').config();

const db_academico = require('./config/db_academicos');
const db_repositorio = require('./config/db_repositorios');
const professor = require('./models/professors');
const thesis = require('./models/thesis');

const app = express();
const port = process.env.port || 3000;

// middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// home
app.get('/', (req, res) => {
    res.render('index');
});

// 1. register professor
app.get('/professor/register', (req, res) => {
    res.render('register_professor');
});

app.post('/professor/register', [
    body('first_name').notEmpty().withMessage('first name is required'),
    body('last_name').notEmpty().withMessage('last name is required'),
    body('email').isEmail().withMessage('valid email is required'),
    body('hire_date').isDate().withMessage('valid date is required')
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    
    professor.create(req.body, (err, result) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ error: 'error registering professor' });
        }
        
        // sync to repository db
        const { first_name, last_name, email } = req.body;
        const insert_ext = 'insert into professor_ext (professor_id, first_name, last_name, email, is_active) values (?, ?, ?, ?, true)';
        db_repositorio.query(insert_ext, [result.insertId, first_name, last_name, email], (err2) => {
            if (err2) console.error('error syncing to repository db:', err2);
        });
        
        res.json({ message: 'professor registered successfully', id: result.insertId });
    });
});

// 2. register thesis
app.get('/thesis/register', (req, res) => {
    db_repositorio.query('select professor_id, first_name, last_name from professor_ext where is_active = true', (err, professors) => {
        if (err) {
            console.error(err);
            return res.status(500).send('error loading professors');
        }
        db_repositorio.query('select status_id, name from status', (err2, statuses) => {
            if (err2) {
                console.error(err2);
                return res.status(500).send('error loading statuses');
            }
            res.render('register_thesis', { professors: professors || [], statuses: statuses || [] });
        });
    });
});

app.post('/thesis/register', [
    body('title').notEmpty().withMessage('title is required'),
    body('start_date').isDate().withMessage('valid start date is required'),
    body('main_tutor').isInt().withMessage('main tutor is required'),
    body('status_id').isInt().withMessage('status is required')
], (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }
    
    thesis.create(req.body, (err, result) => {
        if (err) {
            console.error(err);
            if (err.message && err.message.includes('more than 3 active theses')) {
                return res.status(400).json({ error: err.message });
            }
            return res.status(500).json({ error: 'error registering thesis' });
        }
        res.json({ message: 'thesis registered successfully', id: result.insertId });
    });
});

// 3. check thesis status
app.get('/thesis/check', (req, res) => {
    res.render('check_thesis');
});

app.get('/thesis/status/:id', (req, res) => {
    thesis.find_by_id(req.params.id, (err, results) => {
        if (err) {
            console.error(err);
            return res.status(500).json({ error: 'database error' });
        }
        if (!results || results.length === 0) {
            return res.status(404).json({ error: 'thesis not found' });
        }
        res.json(results[0]);
    });
});

app.listen(port, () => {
    console.log(`server running on http://localhost:${port}`);
});