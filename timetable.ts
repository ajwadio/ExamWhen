import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';
export const timetableTheme=defineTheme({name:'timetable',extends:neutralTheme,tokens:{'--color-accent':'#541212','--color-on-accent':'#ffffff','--color-accent-muted':['#f6eaea','#29191a'],'--color-text-accent':['#541212','#d6a4a4'],'--color-icon-accent':['#541212','#d6a4a4']},localTokens:{'--timetable-accent':'#541212'}});
