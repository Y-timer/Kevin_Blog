import { Router, type Request, type Response } from 'express';
import { MulterError } from 'multer';
import { authenticate } from '../middlewares/auth';
import { avatarUpload, upload } from '../config/upload';
import { uploadController } from '../controllers/upload.controller';

const router = Router();

/** 把 multer 的错误翻译成可读提示，避免 500 直接冒到前端 */
function handleMulterError(error: unknown, res: Response, fallbackMessage: string): boolean {
  if (error instanceof MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      // 头像和配图上限不同，提示文案由调用方给出
      res.status(413).json({ message: fallbackMessage });
    } else {
      res.status(400).json({ message: '请选择一张图片' });
    }
    return true;
  }
  return false;
}

// POST /api/upload/image —— 需要登录，单张文章配图
const receiveImage = upload.single('image');
router.post('/image', authenticate, (req: Request, res: Response, next) => {
  receiveImage(req, res, (error: unknown) => {
    if (handleMulterError(error, res, '图片大小不能超过 5 MB')) return;
    if (error) return next(error);
    void uploadController.uploadImage(req, res);
  });
});

// POST /api/upload/avatar —— 需要登录，单张头像（上限 2 MB）
const receiveAvatar = avatarUpload.single('image');
router.post('/avatar', authenticate, (req: Request, res: Response, next) => {
  receiveAvatar(req, res, (error: unknown) => {
    if (handleMulterError(error, res, '头像大小不能超过 2 MB')) return;
    if (error) return next(error);
    void uploadController.uploadAvatar(req, res);
  });
});

export default router;
