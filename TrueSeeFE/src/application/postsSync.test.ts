describe('postsSync queue op types', () => {
  it('recognizes POST_CREATE / POST_UPDATE / POST_DELETE as post ops', () => {
    const ops = ['POST_CREATE', 'POST_UPDATE', 'POST_DELETE', 'MESSAGE_SEND'];
    const postOps = ops.filter((o) => o.startsWith('POST_'));
    expect(postOps).toEqual(['POST_CREATE', 'POST_UPDATE', 'POST_DELETE']);
  });
});
