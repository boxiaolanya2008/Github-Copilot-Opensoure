import { invoke } from '@/lib/transport';
import {
  WORK_ITEM_RPC,
  type MyWorkListResult,
  type MyWorkUpdateParams,
  type WorkItem,
} from '@shared/domain/workItems';

export function listMyWork(): Promise<MyWorkListResult> {
  return invoke<MyWorkListResult>(WORK_ITEM_RPC.myWorkList);
}

export function updateMyWorkItem(params: MyWorkUpdateParams): Promise<WorkItem> {
  return invoke<WorkItem>(WORK_ITEM_RPC.myWorkUpdate, params);
}
