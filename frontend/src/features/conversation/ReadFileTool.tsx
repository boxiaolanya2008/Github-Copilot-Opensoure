import { LISTING_TOOLS, VIEW_TOOLS, ViewTool } from './ViewTool';

export const READ_FILE_TOOLS = new Set([...VIEW_TOOLS, ...LISTING_TOOLS]);

export { ViewTool as ReadFileTool };

export default ViewTool;
