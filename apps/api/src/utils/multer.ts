import multer from "multer";

// Uploads are held in memory and streamed to Cloudinary; cap size and count so a request
// cannot exhaust API memory.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 10, fields: 50 },
});

export default upload;
