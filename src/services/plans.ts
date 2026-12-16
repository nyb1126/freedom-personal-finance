import { db } from '../db/database'
import { PlanService } from './plan.service'
export const plans = new PlanService(db)
