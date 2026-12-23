import { Router } from 'express';
import { postController } from '../controllers/post.controller';
import { authenticate, requireAdmin } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { postSchema, postUpdateSchema } from '../utils/validators';

const router = Router();

router.get('/', (req, res) => postController.list(req, res));
router.get('/:slug/edit', authenticate, (req, res) => postController.getForEdit(req, res));
router.get('/:slug/neighbors', (req, res) => postController.neighbors(req, res));
router.get('/:slug', (req, res) => postController.getBySlug(req, res));
router.post('/', authenticate, requireAdmin, validate(postSchema), (req, res) => postController.create(req, res));
router.put('/:id', authenticate, requireAdmin, validate(postUpdateSchema), (req, res) => postController.update(req, res));
router.delete('/:id', authenticate, (req, res) => postController.delete(req, res));

export default router;
