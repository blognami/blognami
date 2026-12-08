import { beforeEach, test } from 'node:test';
import assert from 'node:assert';

import { Workspace, reset } from './helpers.js';

beforeEach(reset);

const BLOG_URL = 'http://localhost/';
const POST_BODY = 'Intro\n\n```mermaid\nflowchart TD\n    A --> B\n```\n';
const COMMENT_BODY = 'Reply\n\n```mermaid\nflowchart TD\n    C --> D\n```\n';
const PLAIN_COMMENT_BLOCK = '<pre><code class="language-mermaid">flowchart TD';

const insertPostAndComment = async function(){
    const author = await this.database.users.insert({ name: 'Author', email: 'author@example.com', role: 'user' });
    const post = await this.database.posts.insert({ userId: author.id, title: 'Diagram Post', body: POST_BODY, published: true, access: 'public', enableComments: true });
    const comment = await this.database.comments.insert({ userId: author.id, commentableId: post.id, body: COMMENT_BODY });
    return { post, comment };
};

const renderCommentContext = async function(commentableId){
    const url = new URL(`/_actions/user/comment_context?commentableId=${commentableId}`, BLOG_URL);
    return `${await this.renderView('_actions/user/comment_context', { _method: 'GET', _url: url, _headers: {}, commentableId })}`;
};

test('a post page draws the post body diagram and leaves a comment mermaid block plain', () => Workspace.run(async function() {
    const { post } = await insertPostAndComment.call(this);

    const html = `${await this.renderView('_pageables/_post', { _method: 'GET', _url: new URL(BLOG_URL), _headers: {}, post })}`;

    const commentStart = html.indexOf('data-test-id="comment"');
    assert.ok(commentStart != -1, 'expected the comment to render');
    const postPart = html.slice(0, commentStart);
    const commentPart = html.slice(commentStart);
    assert.ok(postPart.includes('<svg'), 'expected the post body diagram drawn');
    assert.ok(commentPart.includes(PLAIN_COMMENT_BLOCK), 'expected the plain mermaid code block in the comment');
    assert.ok(commentPart.includes('C --&gt; D'), 'expected the comment block code');
    assert.ok(!commentPart.includes('<svg'), 'expected no svg in the comment');
}));

test('comment_context leaves a comment mermaid block plain and draws the post body diagram', () => Workspace.run(async function() {
    const { post, comment } = await insertPostAndComment.call(this);

    const commentHtml = await renderCommentContext.call(this, comment.id);
    assert.ok(commentHtml.includes(PLAIN_COMMENT_BLOCK), 'expected the plain mermaid code block for the comment');
    assert.ok(!commentHtml.includes('<svg'), 'expected no svg for the comment');

    const postHtml = await renderCommentContext.call(this, post.id);
    assert.ok(postHtml.includes('Diagram Post'), 'expected the post context to render');
    assert.ok(postHtml.includes('<svg'), 'expected the post body diagram drawn');
}));
