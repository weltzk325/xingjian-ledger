package app.xingjian.ledger;

import java.math.BigDecimal;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 本机识别一条消费。返回值不带通知原文、卡号、余额或订单号。 */
final class Payment {
    final long amount;
    final String merchant, category;

    private Payment(long cents, String name) {
        amount = cents;
        merchant = name;
        category = categoryOf(name);
    }

    private static String categoryOf(String name) {
        if (name.matches(".*(公交|地铁|出行|打车|加油|停车|客运|铁路|交通).*")) return "交通";
        if (name.matches(".*(面馆|餐厅|饭店|食堂|火锅|外卖|小吃|餐饮|麦当劳|肯德基|早餐|烧烤).*")) return "餐饮";
        if (name.matches(".*(咖啡|奶茶|蛋糕|茶饮|烘焙|甜品).*")) return "零食";
        if (name.matches(".*(超市|便利店|商场|服饰|百货|京东|淘宝).*")) return "购物";
        if (name.matches(".*(书店|书城|教育|课程).*")) return "学习";
        if (name.matches(".*(影院|电影|游戏).*")) return "娱乐";
        if (name.matches(".*(药房|药店|医院|门诊).*")) return "医疗";
        return "其他";
    }

    private static final Pattern EXCLUDED = Pattern.compile(
            "退款|退回|退还|撤销|撤回|失败|关闭|取消|未支付|未付款|待支付|待付款|待扣|即将|预计|预授权|预约|申请|请求|拒绝|过期|不足|异常|尝试|风险|提醒您注意|即享|满减|可领|奖励|待确认|尚未|未完成|已退回|待入账|待还|未成功|延迟到账|预扣|退货|冲正|已退|冻结|解冻|请支付|请付款|已收款到账"
            + "|验证码|动态码|校验码|密码|口令|OTP|登录|安全码|https?://|红包|转账|收款成功|收钱|已到账|入账|收入|还款|提现|充值|代付|兑换|优惠券|返现|立减金"
            + "|外币|美元|美金|日元|港币|港元|欧元|英镑|新台币|USD|JPY|HKD|EUR|\\$|多笔|笔交易|条消息", Pattern.CASE_INSENSITIVE);
    private static final String NUMBER = "(?:\\d{1,3}(?:,\\d{3}){1,2}|\\d{1,9})(?:\\.\\d{1,2})?";
    private static final Pattern MONEY = Pattern.compile(
            "(?:(?:人民币|CNY|[￥¥])\\s*(" + NUMBER + ")(?![\\d.]|,\\d)|(?<![\\d.,-])(" + NUMBER + ")\\s*元)");
    private static final String NAME = "([\\p{L}0-9·()（）-]{2,32})";
    private static final Pattern SHOP = Pattern.compile(
            "(?:收款方|商户名称|商户|商家|收单商户)[:：]\\s*" + NAME + "(?=$|[\\s,，。])");
    private static final Pattern TO = Pattern.compile("(?:你|您)?(?:已)?向\\s*" + NAME + "\\s*(?:成功)?(?:付款|支付)");
    private static final Pattern PAID = Pattern.compile(
            "(?:微信支付凭证|(?:你|您)?(?:已)?(?:支付|付款|扣款)成功|(?:你|您)?已(?:成功)?(?:支付|付款|扣款|消费|支出))"
                    + "[，, ]*(?:实付|实际付款|支付金额|付款金额|金额)?");
    private static final Pattern AMOUNT_FIELD = Pattern.compile("(?:实付|实际付款|付款金额|支付金额|消费金额|金额)");
    private static final Pattern NUMBER_IN_NAME = Pattern.compile("\\d{4,}");

    static boolean isWallet(String source) {
        return source.equals("微信支付") || source.equals("支付宝");
    }

    static String source(String pkg) {
        if ("com.tencent.mm".equals(pkg)) return "微信支付";
        if ("com.eg.android.AlipayGphone".equals(pkg)) return "支付宝";
        if ("cmb.pb".equals(pkg)) return "招商银行";
        if ("com.android.bankabc".equals(pkg)) return "农业银行";
        if ("com.unionpay".equals(pkg)) return "云闪付";
        return null;
    }

    // 只剥掉已知的、完整匹配的附言。任何未识别的第二笔金额仍然拒绝。
    private static final Pattern ALI_BENEFIT = Pattern.compile(
            "[，,]点击领(?:取)?(?:\\d{1,5}个支付宝积分|\\d{1,5}(?:\\.\\d{1,2})?元话费券)[。.]?"
            + "(?:使用花呗支付，请及时还款。)?$");
    private static final Pattern WX_HEADER = Pattern.compile("^(?:\\[\\d{1,4}条\\]\\s*)?微信支付[:：]\\s*");
    // 动账提醒会写明是哪张卡。只说「您的信用卡消费」的多半是活动。
    private static final Pattern BANK = Pattern.compile(
            ".*(?:(?:尾号|尾数|账户|银行卡|储蓄卡|信用卡|借记卡)[^0-9]{0,8}[0-9]{3,4}(?![0-9年])|您于|您在|您通过)"
            + ".*?(?:消费支出|消费|支付支出|支付|扣款|快捷支付)(?:金额|成功)?");
    // 银行还会推月账单、分期和活动，里面的数不是一笔消费。
    private static final Pattern BANK_OTHER = Pattern.compile(
            "账单|分期|本月|本期|上月|上期|本周|上周|昨日|本年|年度|全年|合计|共消费|共支付|共支出|抽奖|好礼|有礼|礼品");
    private static final Pattern BANK_OFFER = Pattern.compile(
            ".*(?:可消费|将于|可享|达标|达到|累计|可获|需|预定|下次|每笔|单笔|任意|首次|首笔|再消费|再支付|还差|限制|限额|无法|不能|满[0-9]|可用).*");
    private static final Pattern AT = Pattern.compile(
            ".*在[【\\[]?(?:(?:财付通|支付宝|微信支付|微信)-)*([\\p{L}0-9·()（）-]{2,32}?)[】\\]]?(?:快捷)?(?:消费|支付)(?:支出)?");

    static Payment parse(String pkg, String title, String text) {
        String source = source(pkg);
        if (source == null || title == null || text == null || title.length() > 48 || text.length() > 512) return null;
        title = title.trim();
        text = text.trim().replaceAll("\\s+", " ").replaceFirst("^[【\\[]微信支付凭证[】\\]]", "微信支付凭证");
        boolean wx = source.equals("微信支付");
        if (wx) {
            Matcher header = WX_HEADER.matcher(text);
            if (header.find()) {
                if (title.equals("微信")) title = source;
                text = text.substring(header.end());
            }
        } else if (source.equals("支付宝") && text.matches("^[你您]有一笔.*元的支出[，,].*")) {
            text = ALI_BENEFIT.matcher(text).replaceFirst("");
        }
        if (EXCLUDED.matcher(title + " " + text).find()) return null;
        Matcher m = MONEY.matcher(text);
        if (!m.find()) return null;
        String prefix = text.substring(0, m.start()).replaceFirst("[，,：: ]+$", "");
        String suffix = text.substring(m.end());
        String raw = m.group(1) != null ? m.group(1) : m.group(2);
        long amount = new BigDecimal(raw.replace(",", "")).movePointRight(2).longValueExact();
        if (amount <= 0 || suffix.matches("^(?:元)?(?:[A-Za-z]|万|亿|千|百|起|以上|以下|可|得|送|返|减|享|即|抽|赢|立|红包).*")) return null;
        boolean wallet = isWallet(source);
        if (m.find()) {
            // 银行的第二个金额只能是余额
            String tail = text.substring(0, m.start());
            if (wallet || !tail.matches(".*(?:可用余额|余额|可用额度)[ ：:]*") || m.find()) return null;
        }
        if (!wallet) {
            if (!BANK.matcher(prefix).matches() || BANK_OFFER.matcher(prefix).matches()
                    || BANK_OTHER.matcher(title + " " + text).find()) return null;
            Matcher shop = SHOP.matcher(text), at = AT.matcher(prefix);
            return make(amount, shop.find() ? shop.group(1) : at.matches() ? at.group(1) : "");
        }

        boolean receipt = wx ? title.equals("微信支付凭证") : title.matches("(?:支付宝)?(?:付款|支付|扣款)成功(?:通知)?");
        boolean expense = !wx && prefix.matches("[你您]有一笔") && suffix.matches("的支出(?:[，,。 ].*)?");
        if (!receipt && !title.equals(source) && !(wx && title.equals("微信"))
                && !(expense && title.equals("交易提醒"))) return null;
        // 普通聊天和待支付订单即使出现数字也不能入账。
        Matcher to = TO.matcher(prefix);
        boolean outgoing = PAID.matcher(prefix).matches()
                || receipt && (prefix.isEmpty() || AMOUNT_FIELD.matcher(prefix).matches())
                || (receipt || prefix.matches("^(?:你|您)已向.*")) && to.matches()
                || expense;
        if (!outgoing || (title.equals("微信") && !prefix.startsWith("微信支付凭证"))) return null;
        Matcher shop = SHOP.matcher(text);
        String name = shop.find() ? shop.group(1) : to.matches() ? to.group(1) : "";
        return make(amount, name);
    }

    private static Payment make(long amount, String name) {
        // 只写了经哪个钱包付的，不算商户名
        return new Payment(amount, NUMBER_IN_NAME.matcher(name).find()
                || name.matches("财付通|支付宝|微信支付|微信|云闪付") ? "" : name);
    }
}
