// Leak detector for words the app must never show (kept encoded on purpose).
module.exports.HIDDEN = new RegExp(Buffer.from('c2V2aWxsYXxzZXZpbGxlfG1hZHJpZHxlc3Bhw7FhfFxic3BhaW5cYnxwYXJbacOtXXN8bG9uZHJlc3xsb25kb258ZXVyb3BlfGFsY1thw6FdemFyfGZsYW1lbmNvfFxidHJpcFxifGJ1ZW4gdmlhamU=', 'base64').toString('utf8'), 'i');
