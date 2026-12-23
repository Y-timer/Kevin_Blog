// Run after both builds, from backend/. The test schema uses an isolated SQLite file.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync, writeFileSync, mkdirSync, unlinkSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const express = require('express');

test('投稿、审核、公开列表、修订、互动与订阅', async (t) => {
  const dir = 'dist/test-db';
  mkdirSync(dir, { recursive: true });
  const schema = readFileSync('prisma/schema.prisma', 'utf8')
    .replace('provider = "prisma-client-js"', 'provider = "prisma-client-js"\n  output = "./client"')
    .replace('provider = "mysql"', 'provider = "sqlite"')
    .replace(/ @db\.\w+(\(\d+\))?/g, '');
  assert.match(schema, /provider = "sqlite"/);
  const file = randomUUID() + '.db';
  writeFileSync(dir + '/' + file, '', { flag: 'wx' });
  process.env.DATABASE_URL = 'file:' + require('node:path').resolve(dir, file).replaceAll('\\', '/');
  process.env.JWT_ACCESS_SECRET = randomUUID();
  process.env.SITE_URL = 'https://kevinblog.site';
  process.env.NODE_ENV = 'test';
  writeFileSync(dir + '/schema.prisma', schema);
  execFileSync(process.execPath, [
    'node_modules/prisma/build/index.js',
    'db',
    'push',
    '--schema',
    dir + '/schema.prisma',
  ]);
  // Bind the compiled routes to the test client before importing the application.
  require('@prisma/client');
  require.cache[require.resolve('@prisma/client')].exports = require('../dist/test-db/client');
  const db = require('../dist/config/prisma').default;
  const { generateAccessToken } = require('../dist/utils/jwt');
  const app = express();
  app.use(express.json(), require('../dist/routes').default);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.close();
    await db.$disconnect();
    unlinkSync(dir + '/' + file);
  });
  async function account(role) {
    const username = randomUUID().slice(0, 10);
    const user = await db.user.create({
      data: { username, email: username + '@example.invalid', password: 'unused', role },
    });
    return generateAccessToken({ userId: user.id, role });
  }
  const admin = await account('ADMIN'),
    writer = await account('USER'),
    reader = await account('USER');
  async function request(path, token, body, status = 200, method = body ? 'POST' : 'GET') {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    assert.equal(response.status, status, method + ' ' + path + ' ' + text.slice(0, 200));
    return response.headers.get('content-type').includes('application/json') ? JSON.parse(text).data : text;
  }
  const payload = {
    title: '笔记 <A> & 分享',
    category: '前端',
    tags: ['代码', '学习'],
    excerpt: '摘要 & 预览',
    content: '正文'.repeat(600),
  };
  const input = { payload, postId: null, submit: false };
  await request('/posts', writer, payload, 403);
  await request('/categories', writer, { name: '前端' }, 403);
  await request('/manuscripts/queue', reader, undefined, 403);
  const draft = await request('/manuscripts', writer, input);
  assert.equal(draft.state, 'DRAFT');
  const path = '/manuscripts/' + draft.id;
  await request(path, reader, undefined, 404);
  assert.equal((await request(path, writer)).payload.content, payload.content);
  async function send(d) {
    return request('/manuscripts', writer, { ...input, id: d.id, revision: d.revision, submit: true });
  }
  const pending = await send(draft);
  assert.equal(pending.state, 'PENDING');
  assert.equal((await request('/posts')).length, 0);
  assert.equal((await request('/tags')).length, 0);
  assert.equal((await request('/manuscripts/queue', admin)).length, 1);
  await request(path + '/review', reader, { revision: pending.revision, approve: true }, 403);
  const withdrawn = await request(path + '/withdraw', writer, { revision: pending.revision });
  await request(path + '/review', admin, { revision: pending.revision, approve: true }, 409);
  const again = await send(withdrawn);
  const returned = await request(path + '/review', admin, { revision: again.revision, approve: false });
  assert.equal(returned.state, 'RETURNED');
  const last = await send(returned);
  const approved = await request(path + '/review', admin, { revision: last.revision, approve: true });
  assert.equal(approved.state, 'PUBLISHED');
  await request(path + '/review', admin, { revision: last.revision, approve: true }, 409);
  const [post] = await request('/posts?summary=1');
  assert.equal((await request('/categories'))[0]._count.posts, 1);
  assert.equal((await request('/tags'))[0]._count.posts, 1);
  assert.ok(post && !('content' in post));
  assert.equal(post.readingMinutes, 4);
  assert.equal((await request('/posts?tagId=' + post.tags[0].id)).length, 1);
  assert.equal((await request('/posts/' + post.slug)).author._count.posts, 1);
  const html = await request('/post/' + post.slug);
  assert.ok(html.includes('<title>笔记 &lt;A&gt; &amp; 分享 - KevinBlog</title>'));
  assert.ok(html.includes('application/ld+json'));
  assert.ok((await request('/sitemap.xml')).includes(post.slug));
  assert.ok((await request('/rss.xml')).includes('摘要 &amp; 预览'));
  await request('/post/missing', undefined, undefined, 404);
  const update = { ...input, postId: post.id, payload: { ...payload, content: '修订稿' }, submit: true };
  await request('/manuscripts', reader, update, 404);
  await request('/posts/' + post.id, writer, { content: '修订稿' }, 403, 'PUT');
  const revision = await request('/manuscripts', writer, update);
  assert.equal((await request('/posts/' + post.slug)).content, payload.content);
  await request('/manuscripts/' + revision.id + '/review', admin, { revision: revision.revision, approve: true });
  assert.equal((await request('/posts/' + post.slug)).content, '修订稿');
  const reaction = (kind, active) => request('/posts/' + post.id + '/reactions', reader, { kind, active }, 200, 'PUT');
  assert.equal((await reaction('like', true)).likes, 1);
  assert.equal((await reaction('like', true)).likes, 1);
  assert.equal((await reaction('like', false)).likes, 0);
  assert.equal((await reaction('favorite', true)).favorite, true);
  assert.equal((await request('/auth/favorites', reader)).length, 1);
  assert.equal((await reaction('favorite', false)).favorite, false);
  const comments = '/comments/post/' + post.id;
  const parent = await request(comments, reader, { content: '你好' }, 201);
  await request(comments, writer, { content: '谢谢', parentId: parent.id }, 201);
  assert.equal((await request(comments)).length, 2);
  await request('/comments/' + parent.id, admin, undefined, 200, 'DELETE');
  assert.equal((await request(comments)).length, 0);
  const direct = await request('/manuscripts', admin, { ...input, submit: true });
  assert.equal(direct.state, 'PUBLISHED');
  assert.equal((await request('/posts')).length, 2);
});
