import { Module, Global } from '@nestjs/common';
import { MailService } from './mail.service';

@Global()
@Module({
  providers: [
    MailService,
    { provide: 'MAIL_SERVICE', useExisting: MailService },
  ],
  exports: [MailService, 'MAIL_SERVICE'],
})
export class MailModule {}
