"use client";

import { request } from "../../../components/admin-module";
import { PostTrash } from "../../../components/post-trash";

export default function TrashPage() {
  return <PostTrash endpoint="/admin/posts/trash" request={request} onRestored={() => {}} />;
}
