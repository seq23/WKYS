// Read-only verification against a dedicated strategy consultation calendar.
export async function verifyStrategyAppointment(env,email,appointment,fetcher=fetch){
 const calendar=env.SPRY_STRATEGY_CALENDAR_ID,token=env.SPRY_CALENDAR_READ_TOKEN;
 if(env.SPRY_CALENDAR_VERIFY_ENABLED!=='true'||!calendar||!token)return null;
 if(typeof email!=='string'||!email.includes('@')||!Number.isFinite(Date.parse(appointment)))return null;
 const start=Date.parse(appointment);
 const query=new URLSearchParams({timeMin:new Date(start-60000).toISOString(),timeMax:new Date(start+60000).toISOString(),singleEvents:'true',showDeleted:'true',maxResults:'250',fields:'nextPageToken,items(id,status,start,end,attendees(email,responseStatus),updated)'});
 const response=await fetcher('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(calendar)+'/events?'+query,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error('Calendar verification unavailable');
 const data=await response.json();
 if(data.nextPageToken||!Array.isArray(data.items))return null;
 const matches=data.items.filter(e=>e.status==='confirmed'&&Date.parse(e.start?.dateTime)===start&&Date.parse(e.end?.dateTime)>start&&typeof e.id==='string'&&e.id.length<=1024&&e.attendees?.some(a=>a.email?.toLowerCase()===email.toLowerCase()&&a.responseStatus!=='declined'));
 if(matches.length!==1)return null;
 const e=matches[0];
 return {event_id:e.id,appointment_at:new Date(start).toISOString(),ends_at:new Date(e.end.dateTime).toISOString()};
}
